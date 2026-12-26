// A long list has a search box in it: any <select> of LONG options or more opens this in place of the browser's own list,
// wherever it is on the page and whenever it was made. The select itself is untouched: what is picked is set on it and
// its change event fires. Words in any order, any part of a name; the arrows, Enter and Escape as in any list.
(() => {
  const LONG = 12;
  const css = document.createElement("style");
  css.textContent = `.pickl { position:fixed; z-index:60; display:flex; flex-direction:column; background:var(--panel); border:1px solid var(--line); border-radius:8px; box-shadow:0 6px 24px #000a; overflow:hidden; }
    .pickl input { margin:6px; padding:5px 8px; font:inherit; font-size:13px; color:var(--text); background:var(--deep, var(--bg)); border:1px solid var(--line); border-radius:5px; outline:none; } .pickl input:focus { border-color:var(--accent); }
    .pickl .items { overflow-y:auto; padding:0 4px 4px; } .pickl .it { padding:4px 8px; border-radius:5px; font-size:13px; cursor:pointer; overflow-wrap:anywhere; }
    .pickl .it.at { background:var(--line); } .pickl .it.cur { color:var(--accent); } .pickl .none, .pickl .of { padding:4px 8px; font-size:12px; color:var(--dim); }`;
  document.head.append(css);
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };
  const long = (e) => { const s = e.target.closest && e.target.closest("select"); return s && !s.disabled && !s.multiple && s.size < 2 && s.options.length >= LONG ? s : null; };
  let shut = null;
  function open(sel, typed) {
    if (shut) shut();
    const r = sel.getBoundingClientRect(), all = [...sel.options].filter((o) => !o.disabled), pop = el("div", "pickl"), q = el("input"), list = el("div", "items");
    q.type = "text"; q.placeholder = "Search"; q.value = typed || ""; q.spellcheck = false;
    const w = Math.min(innerWidth - 16, Math.max(r.width, 340)), below = innerHeight - r.bottom, up = below < 260 && r.top > below;
    Object.assign(pop.style, { width: w + "px", left: Math.max(8, Math.min(r.left, innerWidth - w - 8)) + "px", maxHeight: Math.min(480, (up ? r.top : below) - 12) + "px", [up ? "bottom" : "top"]: (up ? innerHeight - r.top + 2 : r.bottom + 2) + "px" });
    let shown = [], at = 0;
    const mark = () => list.querySelectorAll(".it").forEach((d, i) => { d.classList.toggle("at", i === at); if (i === at) d.scrollIntoView({ block: "nearest" }); });
    const fill = () => {
      const words = q.value.toLowerCase().split(/\s+/).filter(Boolean);
      shown = all.filter((o) => { const t = (o.text + " " + o.value).toLowerCase(); return words.every((x) => t.includes(x)); });
      at = Math.max(0, shown.findIndex((o) => o.selected)); list.textContent = "";
      if (!shown.length) list.append(el("div", "none", "Nothing matches"));
      let of = null;
      shown.forEach((o, i) => {
        const g = o.parentElement.tagName === "OPTGROUP" ? o.parentElement.label : null; if (g && g !== of) list.append(el("div", "of", g)); of = g;
        const d = el("div", "it" + (o.selected ? " cur" : ""), o.text || "\u00a0"); d.onclick = () => take(o); d.onmousemove = () => { if (at !== i) { at = i; mark(); } }; list.append(d); });
      mark();
    };
    const close = () => { pop.remove(); document.removeEventListener("pointerdown", away, true); removeEventListener("resize", close); shut = null; if (sel.isConnected) sel.focus({ preventScroll: true }); };
    const away = (e) => { if (!pop.contains(e.target)) close(); };
    const take = (o) => { close(); if (!o.selected) { o.selected = true; sel.dispatchEvent(new Event("input", { bubbles: true })); sel.dispatchEvent(new Event("change", { bubbles: true })); } };
    q.oninput = fill;
    q.onkeydown = (e) => {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (shown.length) { at = (at + (e.key === "ArrowDown" ? 1 : shown.length - 1)) % shown.length; mark(); } }
      else if (e.key === "Enter") { e.preventDefault(); if (shown[at]) take(shown[at]); }
      else if (e.key === "Escape" || e.key === "Tab") { e.preventDefault(); close(); }
    };
    for (const ev of ["keydown", "keyup", "pointerdown", "mousedown", "wheel", "paste", "copy", "cut"]) pop.addEventListener(ev, (e) => e.stopPropagation());
    pop.append(q, list); document.body.append(pop); shut = close; fill(); q.focus();
    document.addEventListener("pointerdown", away, true); addEventListener("resize", close);
  }
  document.addEventListener("mousedown", (e) => { const s = e.button === 0 && long(e); if (s) { e.preventDefault(); open(s); } }, true);
  document.addEventListener("keydown", (e) => {
    const s = long(e); if (!s || e.ctrlKey || e.metaKey || e.altKey) return;
    if (["Enter", " ", "ArrowDown", "ArrowUp"].includes(e.key)) { e.preventDefault(); e.stopPropagation(); open(s); }
    else if (e.key.length === 1) { e.preventDefault(); e.stopPropagation(); open(s, e.key); }
  }, true);
})();

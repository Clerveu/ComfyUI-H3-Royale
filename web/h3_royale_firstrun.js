// The first Run in Comfy with an H3 Royale box in the workflow: before anything is queued, a note says what the pack
// keeps on disk and where, and that the results page's Settings change it. OK queues the run and is remembered in
// h3_royale.json (told_cache), so it is asked once per Comfy, not per browser. Open settings, Escape or a click
// outside queue nothing.
import { app } from "../../scripts/app.js";
import { api } from "../../scripts/api.js";

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const hasRoyale = (g, seen = new Set()) => {
  if (!g || seen.has(g)) return false;
  seen.add(g);
  return (g._nodes || g.nodes || []).some((n) => n.type === "H3RollingRoyale" || (n.subgraph && hasRoyale(n.subgraph, seen)));
};
let told = false;   // once OK is pressed in this page, it isn't fetched again

async function note() {
  let got;
  try { const r = await api.fetchApi("/h3royale/settings", { cache: "no-store" }); if (!r.ok) throw new Error(r.status); got = await r.json(); }
  catch { return true; }   // the pack's server isn't answering: never block a run over the note
  const n = got.note || {};   // what is said, and whether it was: royale_disk.note, the storyboard page's too
  if (n.told || !n.lines) { told = true; return true; }
  return await new Promise((done) => {
    const back = document.createElement("div");
    back.style.cssText = "position:fixed;inset:0;z-index:10000;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;font:13px/1.5 Arial,Helvetica,sans-serif";
    back.innerHTML = `<div style="background:#2a2a2a;color:#ddd;border-radius:10px;padding:18px 20px;width:560px;max-width:92vw;box-shadow:0 8px 40px #000">
      <div style="font-size:15px;font-weight:bold;margin-bottom:10px">${esc(n.title)}</div>
      ${n.lines.map((x) => `<p style="margin:0 0 10px;overflow-wrap:anywhere">${esc(x)}</p>`).join("")}
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px">
        <button data-a="set" style="background:#444;color:#ddd;border:0;border-radius:6px;padding:6px 14px;cursor:pointer;font:inherit">Open settings</button>
        <button data-a="ok" style="background:#3d6b4c;color:#fff;border:0;border-radius:6px;padding:6px 14px;cursor:pointer;font:inherit">OK</button></div></div>`;
    const end = (v) => { back.remove(); removeEventListener("keydown", key, true); done(v); };
    const key = (e) => { e.stopPropagation(); if (e.key === "Escape") { e.preventDefault(); end(false); } };
    back.onclick = (e) => { if (e.target === back) end(false); };
    back.querySelector('[data-a="set"]').onclick = () => { window.open((api.api_base || "") + "/h3royale#settings", "_blank"); end(false); };
    back.querySelector('[data-a="ok"]').onclick = async () => {
      told = true;
      try { await api.fetchApi("/h3royale/settings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ told_cache: true }) }); } catch {}
      end(true);
    };
    addEventListener("keydown", key, true);
    document.body.appendChild(back);
    back.querySelector('[data-a="ok"]').focus();
  });
}

app.registerExtension({
  name: "H3Royale.FirstRun",
  setup() {
    const queue = app.queuePrompt;
    app.queuePrompt = async function (...args) {
      if (!told && hasRoyale(app.graph) && !(await note())) return false;
      return queue.apply(this, args);
    };
  },
});

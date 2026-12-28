// A person's own settings for the pack's pages, kept in Comfy beside Comfy's own settings (its comfy.settings.json,
// as H3Royale.<key>), so they follow them to any browser. Shared by the results page and the storyboard page:
//   H3P.pref            the values (the defaults until H3P.ready has read them)
//   H3P.ready           a promise: the values read from Comfy
//   H3P.keep(k, v, now) set one and keep it (now: at once, as a page closes)
//   H3P.ping(bad, what) a render or run is over: what "When a render finishes" says (a sound, the tab, a notification),
//                       once for all of this Comfy's pages open in this browser
//   H3P.busy()          the storyboard page is rendering: the results page leaves its runs' pings to it
//   H3P.canNotify       the browser allows notifications here (not over plain http from another machine)
(() => {
  "use strict";
  const PREF0 = { volume: 0.8, muted: false, start_muted: false, ping: "tab", "sb.start": "last", "sb.language": "English", "sb.first": 124,
                  "sb.join": "flow", "sb.nameoff": true, "sb.motion": true, "sb.look": "last", "sb.hold": 0, "sb.roll": 4, "sb.time": "s", "sb.tools": null, "sb.export": "dl", "sb.autosave": true, "sb.films": {}, "sb.tuts": {}, "sb.how": false, "sb.cover": {} };
  const pref = Object.assign({}, PREF0), timers = {}, read = new Set();
  const post = (k) => fetch(`/api/settings/${encodeURIComponent("H3Royale." + k)}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(pref[k]), keepalive: true }).catch(() => {});
  function keep(k, v, now) { pref[k] = v; read.add(k); clearTimeout(timers[k]); if (now) post(k); else timers[k] = setTimeout(() => post(k), 500); }
  const ready = fetch("/api/settings", { cache: "no-store" }).then((r) => (r.ok ? r.json() : {})).then((all) => {
    for (const k of Object.keys(PREF0)) { const v = all && all["H3Royale." + k]; if (v != null && !read.has(k)) { pref[k] = v; read.add(k); } }
  }).catch(() => {});
  const has = (k) => read.has(k);

  const ch = "BroadcastChannel" in window ? new BroadcastChannel("h3royale.ping") : null;
  let pinged = 0, sbBusy = 0;
  if (ch) ch.onmessage = (e) => { if (e.data === "ping") pinged = Date.now(); else if (e.data === "busy") sbBusy = Date.now(); };
  let actx = null;
  function beep(bad) {   // two short notes, up when it is done, down when it failed
    try {
      actx = actx || new AudioContext(); if (actx.state === "suspended") actx.resume();
      (bad ? [660, 440] : [660, 880]).forEach((hz, k) => {
        const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime + k * 0.16;
        o.frequency.value = hz; o.type = "sine"; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.18, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
        o.connect(g).connect(actx.destination); o.start(t); o.stop(t + 0.32);
      });
    } catch (e) { /* no sound here */ }
  }
  let title0 = null;
  function markTab(bad) {
    if (document.hasFocus()) return;
    if (title0 == null) title0 = document.title;
    document.title = (bad ? "✕ " : "✓ ") + title0;
  }
  addEventListener("focus", () => { if (title0 != null) { document.title = title0; title0 = null; } });
  const canNotify = !!(window.isSecureContext && "Notification" in window);
  function ping(bad, what) {
    if (Date.now() - pinged < 8000) return;
    pinged = Date.now(); if (ch) ch.postMessage("ping");
    const how = pref.ping;
    if (how === "sound" || how === "both") beep(bad);
    if (how === "tab" || how === "both") markTab(bad);
    if (how === "notify" && canNotify && Notification.permission === "granted") { try { new Notification(bad ? "Render failed" : "Render finished", { body: what || document.title }); } catch (e) { /* not shown */ } }
  }
  function busy() { if (ch) ch.postMessage("busy"); }
  const sbRendering = () => Date.now() - sbBusy < 12000;
  // the choices for "When a render finishes", as both pages' Settings offer them
  const PINGS = [["tab", "Mark the tab"], ["sound", "Play a sound"], ["both", "Play a sound and mark the tab"], ...(canNotify ? [["notify", "Show a notification"]] : []), ["none", "Nothing"]];
  window.H3P = { pref, ready, keep, has, ping, busy, sbRendering, beep, canNotify, PINGS };
})();

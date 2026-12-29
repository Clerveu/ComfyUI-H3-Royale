// What a running take is busy with, and how long the rest of a run will take: one copy, for the results page
// (core.js, RY.left) and the storyboard page (sb.js). Read from the run's manifest as the Royale writes it
// (rolling_royale.py, on_progress): each piece's sampling stages (lo, hi) and the steps beside them, its words and
// references read (read), the piece turned into frames (dec), a bridge's colour eased (ease), then the film put
// together with its looks, fades and edits (post) and written (fin), both on the take's progress.
//   H3G.doing(take)             -> "rendering shot 3, step 4 of 6", "reading bridge 2's words and pictures (4 of 6)", ... or ""
//   H3G.said(take)              -> the same, holding the last thing said over the second or so between two steps
//   H3G.left(man, now, pieces)  -> {run: seconds, takes: {"arm-take": seconds}} or null when nothing says
//     now: Comfy's clock in seconds. pieces(take): its progress rows once they have come in, else what the run expects
(() => {
  const ST = ["lo", "hi"], SIZED = ["dec", "ease"];
  const pending = (st) => st === "waiting" || st === "render";
  const H3G = {
    doing(t) {
      const g = t && t.progress; if (!g) return "";
      const P = g.pieces || [];
      const s = P.find((p) => p.lo === "rendering" || p.hi === "rendering");
      if (s) return `${s.hi === "rendering" ? "upscaling" : "rendering"} ${s.name}` + (s.tick && s.tick[1] > 1 ? `, step ${Math.min(s.tick[0] + 1, s.tick[1])} of ${s.tick[1]}` : "");
      const r = P.find((p) => p.read === "doing");
      if (r) { const all = P.filter((p) => p.read); return `reading ${r.name}'s words and pictures` + (all.length > 1 ? ` (${all.filter((p) => p.read === "done").length + 1} of ${all.length})` : ""); }
      const e = P.find((p) => p.ease === "doing"); if (e) return `easing ${e.name}'s colour`;
      const d = P.find((p) => p.dec === "doing"); if (d) return `decoding ${d.name}`;
      const w = g.doing && g.doing.what;
      return { start: "getting ready", lock: "drawing the lock", together: "putting the film together", write: "writing the file" }[w] || "";
    },
    said(t) {
      const d = H3G.doing(t), k = (t && t.file) || "", m = H3G._last || (H3G._last = {});
      if (d) { m[k] = [d, Date.now()]; return d; }
      return m[k] && Date.now() - m[k][1] < 4000 ? m[k][0] : "";
    },
    left(man, now, pieces) {
      // each u_ is the seconds that step is expected to take on this machine (rolling_royale.py, "time"), put right by how
      // far off this run's own finished steps were. A run from before 12-22 has units there, and its own rate for them
      const sum = {}, add = (k, s, u) => { const x = sum[k] || (sum[k] = [0, 0]); x[0] += s; x[1] += u; };
      let gap = 0, ng = 0;
      for (const a of man.arms || []) for (const t of a.takes || []) {
        const g = t.progress || {}, ev = [];
        for (const p of g.pieces || []) {
          for (const k of ST) if (p[k] === "done" && p[k + "_at"] != null && p[k + "_s"] != null && p["u_" + k]) { add("sample", p[k + "_s"], p["u_" + k]); ev.push({ at: p[k + "_at"], s: p[k + "_s"] }); }
          for (const k of SIZED) if (p[k] === "done" && p[k + "_s"] != null && p["u_" + k]) add(k, p[k + "_s"], p["u_" + k]);
          if (p.read === "done" && p.read_s != null) add("read", p.read_s, p.u_read || 1);
        }
        for (const k of ["post", "fin"]) if (g[k] === "done" && g[k + "_s"] != null && g["u_" + k]) add(k, g[k + "_s"], g["u_" + k]);
        ev.sort((x, y) => x.at - y.at);
        ev.forEach((e, i) => { if (i) { gap += Math.max(0, e.at - ev[i - 1].at - e.s); ng++; } });   // a take's first piece carries the model load: no gap
      }
      const r = man.rate || {}, rate = (k) => (sum[k] && sum[k][1] ? sum[k][0] / sum[k][1] : r[k]);
      const sample = sum.sample && sum.sample[1] ? sum.sample[0] / sum.sample[1] : r.sample != null ? r.sample : r.k;
      if (sample == null) return null;
      const over = ng ? gap / ng : r.overhead || 0;   // a manifest from before the steps were told: one number a piece for all of them
      const step = (st, secs, t0) => (pending(st) ? secs : st === "rendering" || st === "doing" ? Math.max(0, secs - (now - (t0 || now))) : 0);
      // a sampling stage: its steps, and the wait before the first of them (the model loading, the upscaler). Once a step
      // is done the ones left go by how long the steps are taking (from the second on), and count from the last one
      const stage = (p, k) => {
        const secs = (p["u_" + k] || 0) * sample, T = p.tick;
        if (p[k] !== "rendering" || !T || !T[0] || p.tick_at == null) return step(p[k], secs + (p["pre_" + k] || 0), p[k + "_t0"]);
        const each = T[0] > 1 && p.tick_1 != null ? (p.tick_at - p.tick_1) / (T[0] - 1) : secs / T[1];
        return Math.max(0, each * (T[1] - T[0]) - (now - p.tick_at));
      };
      const takes = {}; let run = 0;
      (man.arms || []).forEach((a) => (a.takes || []).forEach((t, i) => {
        if (t.status !== "rendering" && t.status !== "waiting") return;
        const P = pieces(t), g = (t.status === "rendering" && t.progress && (t.progress.pieces || []).length ? t.progress : t.expect) || {};
        let x = 0;
        if (P && P.length) {
          const told = P.some((p) => p.dec != null);
          for (const p of P) {
            for (const k of ST) if (p[k] != null) x += stage(p, k) + (!told && (pending(p[k]) || p[k] === "rendering") ? over : 0);
            if (!told) continue;
            if (p.read != null) x += step(p.read, (p.u_read || 1) * (rate("read") || 0), p.read_t0);
            for (const k of SIZED) if (p[k] != null) x += step(p[k], (p["u_" + k] || 0) * (rate(k) || 0), p[k + "_t0"]);
          }
          for (const k of ["post", "fin"]) if (told && g[k] != null) x += step(g[k], (g["u_" + k] || 0) * (rate(k) || 0), g[k + "_t0"]);
        } else x = (a.units || 0) * (r.k != null ? r.k : sample) + (a.n_pieces || 0) * (r.overhead || 0);   // not named yet: every piece counted as a render, at a whole take's rate
        takes[`${a.n}-${i}`] = x; run += x;
      }));
      return { run, takes };
    },
  };
  window.H3G = H3G;
})();

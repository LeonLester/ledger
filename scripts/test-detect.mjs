import { detectPlates } from "../src/lib/detect.ts";
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
const near = (a, b, e) => Math.abs(a - b) <= e;

// deterministic noise
let seed = 7; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);

/** a gym-ish frame: gradient wall, a dark plate with a lighter rim, rubber ring and hub, plus some clutter and noise */
function frame(w, h, plates, { noise = 6, clutter = true } = {}) {
  const d = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) d[y * w + x] = 150 + (x / w) * 30 + (y / h) * 10;
  const disc = (cx, cy, r, v) => { for (let y = Math.max(0, Math.floor(cy - r)); y < Math.min(h, cy + r + 1); y++) for (let x = Math.max(0, Math.floor(cx - r)); x < Math.min(w, cx + r + 1); x++) if (Math.hypot(x - cx, y - cy) <= r) d[y * w + x] = v; };
  if (clutter) { for (let y = 0; y < h; y++) for (let x = 60; x < 72; x++) d[y * w + x] = 60; for (let x = 0; x < w; x++) for (let y = h - 30; y < h - 22; y++) d[y * w + x] = 90; }
  for (const [cx, cy, r] of plates) { disc(cx, cy, r, 40); disc(cx, cy, r * 0.93, 70); disc(cx, cy, r * 0.55, 45); disc(cx, cy, r * 0.12, 200); }
  for (let i = 0; i < d.length; i++) d[i] = Math.max(0, Math.min(255, d[i] + (rnd() - 0.5) * 2 * noise));
  return { w, h, d };
}

const a = detectPlates(frame(480, 270, [[300, 140, 62]]));
ok(a.length >= 1, "finds a plate");
ok(a[0] && near(a[0].x, 300, 2) && near(a[0].y, 140, 2), `centre within 2 px: ${a[0]?.x.toFixed(1)}, ${a[0]?.y.toFixed(1)}`);
ok(a[0] && near(a[0].r, 62, 4), `radius is the rim, not the hub: ${a[0]?.r}`);

const b = detectPlates(frame(480, 270, [[150, 120, 30], [330, 150, 70]]));
ok(b.length >= 2, "finds two plates");
const big = b.find((c) => near(c.x, 330, 4)), small = b.find((c) => near(c.x, 150, 4));
ok(big && near(big.r, 70, 4), "big plate radius " + big?.r);
ok(small && near(small.r, 30, 4), "small plate radius " + small?.r);

const c = detectPlates(frame(480, 270, [[240, 130, 55]], { noise: 14 }));
ok(c[0] && near(c[0].x, 240, 3) && near(c[0].y, 130, 3) && near(c[0].r, 55, 4), "survives heavier noise");

const e = detectPlates(frame(480, 270, [], { clutter: true }));
ok(e.length === 0 || e[0].score < 0.5, "no plate in the frame gives nothing convincing: " + e.length);

const t0 = Date.now(); detectPlates(frame(480, 270, [[300, 140, 62]])); ok(Date.now() - t0 < 400, "fast enough: " + (Date.now() - t0) + " ms");
if (fails) process.exit(1); console.log("plate detection tests ok");

import { jointProfile, leverGeometry, leverProfile, pivotCheck, torqueNm } from "../src/lib/leverpath.ts";
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
const near = (a, b, e) => Math.abs(a - b) <= e;
// 3 reps, 30 fps. The force point moves 60 cm along a 45 degree line. The load rises 0.5 cm per cm of travel at first, 1.5 at the end.
const px = 0.5; // cm per px
const pts = (fn) => { const L = [], F = []; for (let i = 0; i <= 270; i++) { const t = i / 30, ph = (t % 3) / 3, u = ph < 0.5 ? ph * 2 : 2 - ph * 2; const [s, h] = fn(u); L.push({ t, x: 100, y: 400 - h / px }); F.push({ t, x: 200 + (s * Math.SQRT1_2) / px, y: 300 - (s * Math.SQRT1_2) / px }); } return { L, F }; };
// travel s = 60u, rise h = 60 * (0.5u + 0.5u^2) -> slope 0.5 at start, 1.5 at end
const a = pts((u) => [60 * u, 60 * (0.5 * u + 0.5 * u * u)]);
const r = leverProfile(a.L, a.F, px);
ok(r && r.reps.length === 3, "finds 3 reps");
ok(near(r.travel, 60, 4), "force point travel is 60 cm, got " + r?.travel);
ok(near(r.rise, 60, 4), "load rise is 60 cm, got " + r?.rise);
ok(near(r.ratio, 1, 0.05) && r.verdict === "even", "mean ratio 1");
ok(r.prof[0] < 0.75 && r.prof[9] > 1.25 && r.prof[0] < r.prof[5] && r.prof[5] < r.prof[9], "curve rises from 0.5 to 1.5: " + r.prof.map((v) => v.toFixed(2)).join(" "));
const b = pts((u) => [60 * u, 90 * u]);
const rb = leverProfile(b.L, b.F, px);
ok(near(rb.ratio, 1.5, 0.08) && rb.verdict === "disadvantage", "ratio 1.5 is a disadvantage, got " + rb?.ratio);
ok(rb.prof.every((v) => near(v, 1.5, 0.15)), "flat curve at 1.5");
ok(leverProfile(a.L.slice(0, 4), a.F.slice(0, 4), px) === null, "too short gives null");
const flat = a.L.map((p) => ({ ...p, y: 400 }));
ok(leverProfile(flat, a.F, px) === null, "load that never rises gives null");
// joint 20 cm to the side of a vertical push: lever arm 20 cm all the way, angle read back
const fr = a.L.map((p, i) => ({ ang: { knee: 90 + (i % 90) / 3 }, pos: { knee: [20, 0] } }));
const jp = jointProfile(r, fr, ["knee", "hip"]);
ok(jp.length === 1 && jp[0].id === "knee", "joint with no frames is left out");
const f45 = a.F[a.F.length - 1];
ok(jp[0].arm.length === 10 && jp[0].ang.length === 10, "ten steps per joint");
ok(near(torqueNm(100, 20), 196.2, 0.1), "100 kg on a 20 cm arm is 196 N m");
const v = pts((u) => [60 * u, 60 * u]);
const vf = v.L.map(() => ({ ang: { hip: 100 }, pos: { hip: [0, 0] } }));
const vr = leverProfile(v.L, v.F.map((p) => ({ ...p, x: 200 })), px);
const jv = jointProfile(vr, vf.map((x, i) => ({ ang: x.ang, pos: { hip: [30, 0] } })), ["hip"]);
ok(jv.length === 1 && jv[0].arm.every((x) => near(x, 30, 3)), "vertical push, joint 30 cm to the side: arm 30 cm, got " + jv[0]?.arm.join(" "));
// pendulum: pivot at (180,60) px, load 230 px along the arm, push point 130 px along it, arm swings 78 to 52 degrees below horizontal, 0.5 cm/px
{
  const P = [180, 60], cm = 0.5, L = [], F = [];
  for (let i = 0; i <= 225; i++) {
    const t = i / 30, u = 0.5 - 0.5 * Math.cos((2 * Math.PI * t) / 2.5), th = ((78 - 26 * u) * Math.PI) / 180;
    L.push({ t, x: P[0] + 230 * Math.cos(th) + (i % 3 - 1) * 0.3, y: P[1] + 230 * Math.sin(th) });
    F.push({ t, x: P[0] + 130 * Math.cos(th), y: P[1] + 130 * Math.sin(th) + (i % 2 - 0.5) * 0.3 });
  }
  const res = leverProfile(L, F, cm);
  ok(res && res.reps.length === 3, "pendulum: 3 reps, got " + res?.reps.length);
  const g = leverGeometry(L, F, cm, null);
  ok(g && g.source === "fitted" && near(g.pivot[0], P[0], 4) && near(g.pivot[1], P[1], 4), "pivot found from the paths alone: " + g?.pivot.map((v) => v.toFixed(1)));
  ok(g && near(g.loadArm, 115, 3) && near(g.userArm, 65, 2), `arms 115 and 65 cm: ${g?.loadArm.toFixed(1)}, ${g?.userArm.toFixed(1)}`);
  ok(g && g.rigid, "arms keep their length, so it is a rigid lever");
  ok(g && near(Math.abs(g.sweep), 26, 3), "arm turns 26 degrees: " + g?.sweep.toFixed(1));
  const gm = leverGeometry(L, F, cm, [190, 66]);
  ok(gm && gm.source === "marked" && near(gm.off, Math.hypot(10, 6) * cm, 2.5), "a pivot mark 5.8 cm off is reported as off: " + gm?.off?.toFixed(1));
  const chk = pivotCheck(res, L, F, P);
  ok(chk && chk.every((v, q) => near(v, res.prof[q], 0.12)), "pivot geometry gives the same curve as virtual work: " + chk?.map((v) => v.toFixed(2)).join(" ") + " vs " + res.prof.map((v) => v.toFixed(2)).join(" "));
  // straight line travel (a sled) has no pivot
  const SL = L.map((p) => ({ ...p, x: 100, y: 400 - (p.y - 60) })), SF = F.map((p) => ({ ...p, x: 200 + (p.y - 60) * 0.5, y: 300 - (p.y - 60) * 0.5 }));
  ok(leverGeometry(SL, SF, cm, null) === null, "straight travel has no pivot to find");
}
if (fails) process.exit(1); console.log("lever path tests ok");

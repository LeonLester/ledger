import type { Pt } from "./barpath";
import { fitCircle } from "./detect";
import type { JointId } from "./joints";
import type { JointCurve } from "../types";

/**
 * Resistance curve of a machine from video. Two points are tracked:
 *  - the load (a plate or the sled): only its vertical rise counts, because gravity acts straight down;
 *  - the force point (foot on the platform, hand on the handle): its total path length counts.
 * By virtual work, force at the force point = plate weight x (load rise / force point travel), whatever the angles.
 * A ratio above 1 is a mechanical disadvantage: you feel more than the plates weigh.
 */
export interface LeverRep {
  /** load rise in cm */ rise: number;
  /** force point travel in cm */ travel: number;
  /** rise / travel */ ratio: number;
  /** ratio in each tenth of the travel, 0 = start of the push */ prof: number[];
  /** first and last frame of the push */ a: number; b: number;
}
export interface LeverResult {
  reps: LeverRep[];
  /** mean rise, travel and ratio over the reps */ rise: number; travel: number; ratio: number;
  /** median ratio in each tenth of the travel */ prof: number[];
  /** rows for export: time, load height, force point travel, ratio so far */
  series: { t: number; loadUp: number; fx: number; fy: number; s: number }[];
  verdict: "disadvantage" | "advantage" | "even";
}
export const BINS = 10;

const smooth = (a: number[], k = 2) => a.map((_, i) => { let s = 0, n = 0; for (let j = Math.max(0, i - k); j <= Math.min(a.length - 1, i + k); j++) { s += a[j]; n++; } return s / n; });
const median = (a: number[]) => { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : 0; };

/** value of y at path length s, by linear interpolation. s is non-decreasing. */
function at(s: number[], y: number[], a: number, b: number, target: number) {
  let i = a;
  while (i < b && s[i + 1] < target) i++;
  const ds = s[i + 1] - s[i];
  return ds > 1e-9 ? y[i] + ((y[i + 1] - y[i]) * (target - s[i])) / ds : y[i];
}

/**
 * @param load tracked pixels of the load point
 * @param force tracked pixels of the force point, same frames
 * @param cmPerPx scale from the reference plate (45 cm across)
 * @param minRise smallest load rise in cm that counts as a rep
 */
export function leverProfile(load: Pt[], force: Pt[], cmPerPx: number, minRise = 8): LeverResult | null {
  const n = Math.min(load.length, force.length);
  if (n < 8) return null;
  const t = load.slice(0, n).map((p) => p.t);
  const up = smooth(load.slice(0, n).map((p) => -(p.y - load[0].y) * cmPerPx));
  const fx = smooth(force.slice(0, n).map((p) => (p.x - force[0].x) * cmPerPx));
  const fy = smooth(force.slice(0, n).map((p) => -(p.y - force[0].y) * cmPerPx));
  const s = [0];
  for (let i = 1; i < n; i++) s.push(s[i - 1] + Math.hypot(fx[i] - fx[i - 1], fy[i] - fy[i - 1]));

  // turning points of the load height, with hysteresis so noise does not make reps
  const hyst = Math.max(2, minRise * 0.45);
  const turns: { i: number; kind: "lo" | "hi" }[] = [];
  let dir: 0 | 1 | -1 = 0, hi = 0, lo = 0;
  for (let i = 0; i < n; i++) {
    if (up[i] >= up[hi]) hi = i;
    if (up[i] <= up[lo]) lo = i;
    if (dir !== -1 && up[hi] - up[i] > hyst) { turns.push({ i: hi, kind: "hi" }); dir = -1; lo = i; }
    else if (dir !== 1 && up[i] - up[lo] > hyst) { turns.push({ i: lo, kind: "lo" }); dir = 1; hi = i; }
  }
  if (dir === 1) turns.push({ i: hi, kind: "hi" }); else if (dir === -1) turns.push({ i: lo, kind: "lo" });

  const reps: LeverRep[] = [];
  for (let k = 0; k < turns.length - 1; k++) {
    const a = turns[k].i, b = turns[k + 1].i;
    if (turns[k].kind !== "lo" || turns[k + 1].kind !== "hi") continue;
    const rise = up[b] - up[a], travel = s[b] - s[a];
    if (rise < minRise || travel < 1) continue;
    const base = s[a], rel = s.map((v) => v - base);
    const prof: number[] = [];
    for (let q = 0; q < BINS; q++) {
      const y0 = at(rel, up, a, b - 1, (travel * q) / BINS), y1 = at(rel, up, a, b - 1, (travel * (q + 1)) / BINS);
      prof.push((y1 - y0) / (travel / BINS));
    }
    reps.push({ rise, travel, ratio: rise / travel, prof, a, b });
  }
  if (!reps.length) return null;
  const avg = (f: (r: LeverRep) => number) => reps.reduce((m, r) => m + f(r), 0) / reps.length;
  const rise = avg((r) => r.rise), travel = avg((r) => r.travel), ratio = rise / travel;
  return {
    reps, rise, travel, ratio,
    prof: Array.from({ length: BINS }, (_, q) => median(reps.map((r) => r.prof[q]))),
    series: t.map((tt, i) => ({ t: tt, loadUp: up[i], fx: fx[i], fy: fy[i], s: s[i] })),
    verdict: ratio > 1.03 ? "disadvantage" : ratio < 0.97 ? "advantage" : "even",
  };
}

const f = (v: number, d = 2) => v.toFixed(d);
/** the curve, then the raw series, as CSV text */
export function leverCsv(r: LeverResult, plates: number | null, joints: JointCurve[] = []): string {
  const lines = ["part,travel_pct,kg_felt_per_kg_plates" + (plates ? ",kg_felt" : "")];
  r.prof.forEach((v, q) => lines.push(`curve,${(q + 0.5) * (100 / BINS)},${f(v, 3)}${plates ? "," + f(v * plates, 1) : ""}`));
  if (joints.length) {
    lines.push("", "part,joint,travel_pct,angle_deg,lever_arm_cm" + (plates ? ",torque_Nm" : ""));
    for (const j of joints) j.ang.forEach((a, q) => lines.push(`joint,${j.id},${(q + 0.5) * (100 / BINS)},${f(a, 1)},${f(j.arm[q], 1)}${plates ? "," + f(torqueNm(r.prof[q] * plates, j.arm[q]), 1) : ""}`));
  }
  lines.push("", "part,t_s,load_up_cm,force_x_cm,force_y_cm,force_path_cm");
  r.series.forEach((p) => lines.push(`series,${f(p.t)},${f(p.loadUp)},${f(p.fx)},${f(p.fy)},${f(p.s)}`));
  return lines.join("\n");
}

/** What the body looked like in one frame: joint angles in degrees and joint positions in cm, x right and y up, from the same origin as `series`. */
export interface JointFrame { ang: Partial<Record<JointId, number>>; pos: Partial<Record<JointId, [number, number]>> }

/**
 * Internal leverage. The resistance acts along the line the force point moves on, against its motion. The distance from a joint to
 * that line is the lever arm the load has on the joint, and arm x force is the torque the muscles must beat. Both are read in each
 * tenth of the stroke and the median over the reps is kept.
 */
export function jointProfile(res: LeverResult, frames: (JointFrame | null)[], ids: JointId[]): JointCurve[] {
  const out: JointCurve[] = [];
  for (const id of ids) {
    const angs: number[][] = Array.from({ length: BINS }, () => []), arms: number[][] = Array.from({ length: BINS }, () => []);
    for (const r of res.reps) {
      const base = res.series[r.a].s;
      for (let q = 0; q < BINS; q++) {
        const lo = (r.travel * q) / BINS, hi = (r.travel * (q + 1)) / BINS;
        const idx: number[] = [];
        for (let i = r.a; i <= r.b; i++) { const d = res.series[i].s - base; if (d >= lo && (d < hi || (q === BINS - 1 && d <= hi))) idx.push(i); }
        if (idx.length < 2) continue;
        const dx = res.series[idx[idx.length - 1]].fx - res.series[idx[0]].fx, dy = res.series[idx[idx.length - 1]].fy - res.series[idx[0]].fy;
        const len = Math.hypot(dx, dy);
        const seen = idx.filter((i) => frames[i]?.ang[id] != null && frames[i]?.pos[id]);
        if (len < 1e-6 || !seen.length) continue;
        const m = (f: (i: number) => number) => seen.reduce((t, i) => t + f(i), 0) / seen.length;
        const jx = m((i) => frames[i]!.pos[id]![0]), jy = m((i) => frames[i]!.pos[id]![1]);
        const px = m((i) => res.series[i].fx), py = m((i) => res.series[i].fy);
        arms[q].push(Math.abs((jx - px) * (dy / len) - (jy - py) * (dx / len)));
        angs[q].push(m((i) => frames[i]!.ang[id]!));
      }
    }
    const fill = (a: number[][]) => {
      const v = a.map((x) => (x.length ? median(x) : NaN));
      if (v.filter((x) => !Number.isNaN(x)).length < BINS * 0.6) return null;
      for (let i = 0; i < v.length; i++) if (Number.isNaN(v[i])) { let j = i - 1; while (j >= 0 && Number.isNaN(v[j])) j--; let k = i + 1; while (k < v.length && Number.isNaN(v[k])) k++; v[i] = j >= 0 ? v[j] : v[k]; }
      return v.map((x) => +x.toFixed(1));
    };
    const ang = fill(angs), arm = fill(arms);
    if (ang && arm) out.push({ id, ang, arm });
  }
  return out;
}

/** N·m of torque on a joint for each tenth of the stroke, from kg felt at the force point and the lever arm in cm */
export const torqueNm = (kg: number, armCm: number) => kg * 9.81 * (armCm / 100);

/** What the tracked points say about the lever itself. Lengths in cm, angles in degrees, points in frame pixels. */
export interface LeverGeo {
  pivot: [number, number]; source: "marked" | "fitted";
  /** pivot to load point, and pivot to push point, averaged over the clip */
  loadArm: number; userArm: number;
  /** both arms keep their length, so the machine turns about this one point */
  rigid: boolean;
  /** angle of the push arm above horizontal at the start, and the most it turns, signed */
  from: number; sweep: number;
  /** the pivot the two paths imply on their own, and how far the marked one is from it */
  fitted: [number, number] | null; off: number | null;
}

const angDiff = (a: number, b: number) => { let d = a - b; while (d > 180) d -= 360; while (d < -180) d += 360; return d; };

/**
 * Finds the point a lever turns about. Each tracked point on a rigid lever moves on a circle round the pivot, so a circle fitted to
 * its path gives the pivot with no marking. If both paths agree on one centre that is the pivot; if you also marked it, the two are compared.
 */
export function leverGeometry(load: Pt[], force: Pt[], cmPerPx: number, marked: [number, number] | null = null): LeverGeo | null {
  const n = Math.min(load.length, force.length);
  if (n < 8) return null;
  const arc = (pts: Pt[]) => {
    const q = pts.slice(0, n).map((p) => [p.x, p.y]);
    const f = fitCircle(q); if (!f) return null;
    // the arc has to turn enough to say where its centre is, and fit well
    let a = Math.atan2(q[0][1] - f.y, q[0][0] - f.x), lo = 0, hi = 0, acc = 0;
    for (const p of q) { const b = Math.atan2(p[1] - f.y, p[0] - f.x); acc += angDiff((b * 180) / Math.PI, (a * 180) / Math.PI); a = b; lo = Math.min(lo, acc); hi = Math.max(hi, acc); }
    return hi - lo >= 10 && f.rmse <= f.r * 0.05 && f.r * cmPerPx >= 5 && f.r * cmPerPx <= 500 ? f : null;
  };
  const a = arc(load), b = arc(force);
  let fitted: [number, number] | null = null;
  if (a && b) { if (Math.hypot(a.x - b.x, a.y - b.y) <= Math.max(a.r, b.r) * 0.2) fitted = [(a.x + b.x) / 2, (a.y + b.y) / 2]; }
  else if (a || b) { const o = (a ?? b)!; fitted = [o.x, o.y]; }
  const P = marked ?? fitted;
  if (!P) return null;
  const dl = load.slice(0, n).map((p) => Math.hypot(p.x - P[0], p.y - P[1]) * cmPerPx);
  const df = force.slice(0, n).map((p) => Math.hypot(p.x - P[0], p.y - P[1]) * cmPerPx);
  const mean = (v: number[]) => v.reduce((t, x) => t + x, 0) / v.length;
  const cv = (v: number[]) => { const m = mean(v); return m > 0 ? Math.sqrt(mean(v.map((x) => (x - m) ** 2))) / m : 1; };
  const ang = force.slice(0, n).map((p) => (Math.atan2(-(p.y - P[1]), p.x - P[0]) * 180) / Math.PI);
  let acc = 0, lo = 0, hi = 0;
  for (let i = 1; i < ang.length; i++) { acc += angDiff(ang[i], ang[i - 1]); lo = Math.min(lo, acc); hi = Math.max(hi, acc); }
  return {
    pivot: [P[0], P[1]], source: marked ? "marked" : "fitted",
    loadArm: mean(dl), userArm: mean(df), rigid: cv(dl) < 0.06 && cv(df) < 0.06,
    from: ang[0], sweep: Math.abs(hi) >= Math.abs(lo) ? hi : lo,
    fitted, off: marked && fitted ? Math.hypot(marked[0] - fitted[0], marked[1] - fitted[1]) * cmPerPx : null,
  };
}

/**
 * The same resistance curve, read from the lever geometry: for a pure turn about the pivot, with the push at right angles to the arm,
 * kg felt per kg of plates is (sideways distance of the load from the pivot) / (distance of the push point from the pivot).
 * Used to check the measured curve, not to replace it.
 */
export function pivotCheck(res: LeverResult, load: Pt[], force: Pt[], pivot: [number, number]): number[] | null {
  const bins: number[][] = Array.from({ length: BINS }, () => []);
  for (const r of res.reps) {
    const base = res.series[r.a].s;
    for (let i = r.a; i <= r.b && i < load.length && i < force.length; i++) {
      const q = Math.min(BINS - 1, Math.floor(((res.series[i].s - base) / (r.travel || 1)) * BINS));
      const dF = Math.hypot(force[i].x - pivot[0], force[i].y - pivot[1]);
      if (q >= 0 && dF > 1e-6) bins[q].push(Math.abs(load[i].x - pivot[0]) / dF);
    }
  }
  if (bins.some((b) => !b.length)) return null;
  return bins.map((b) => median(b));
}

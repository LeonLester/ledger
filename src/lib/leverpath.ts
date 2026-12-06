import type { Pt } from "./barpath";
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

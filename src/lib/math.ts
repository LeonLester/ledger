import type { ExLog, SetLog, Unit } from "../types";
import { DEFAULT_WARM, effReps, est1rm, formulas } from "./formulas";

export const round = (n: number, step = 0.5) => Math.round(n / step) * step;
export const fmtW = (n: number | null | undefined) => (n == null ? "" : Number.isInteger(n) ? String(n) : String(+n.toFixed(2)));
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
export const unitLabel = (u: Unit | null | undefined) => (u === "lb" ? "lb" : u === "pin" ? "pin" : "kg");
export const defaultIncrement = (u: Unit) => (u === "lb" ? 5 : u === "pin" ? 0.5 : 2.5);

/** reps that count for a one-sided set: the weaker side, or the only side entered */
export const sidesReps = (x: { l: number | null; r: number | null }) => { const v = [x.l, x.r].filter((n): n is number => n != null); return v.length ? Math.min(...v) : null; };
/**
 * One-sided set with myo mini-sets: the side with the lower total (first reps plus its mini-sets) decides what counts, as the weaker side does without mini-sets.
 * Returns the `reps` and `myo` to store on the set.
 */
export function settleSides(sides: { l: number | null; r: number | null }, mini: { l: number[]; r: number[] }): { reps: number | null; myo: number[] } {
  const sum = (a: number[]) => a.reduce((x, y) => x + (y > 0 ? y : 0), 0);
  const have = ([["l", sides.l], ["r", sides.r]] as const).filter((x): x is readonly ["l" | "r", number] => x[1] != null);
  if (!have.length) return { reps: null, myo: [] };
  const weaker = have.reduce((a, b) => (b[1] + sum(mini[b[0]]) < a[1] + sum(mini[a[0]]) ? b : a));
  return { reps: weaker[1], myo: mini[weaker[0]].slice() };
}
export const worked = (s: SetLog) => !s.warm && s.reps != null && s.reps > 0;
/** the sets that count as training: everything except warm-ups. Warm-ups stay in the log, so use this for any calculation over sets. */
export const working = (sets: SetLog[]) => sets.filter((s) => !s.warm);
/** warm-up sets first, each group in its own order */
export const warmFirst = (sets: SetLog[]) => [...sets.filter((s) => s.warm), ...working(sets)];

/** A set with mini-sets (myo-reps, rest-pause), or one flagged as such before any mini-set is logged. */
export const isMyo = (s: SetLog) => !!s.myoOn || (s.myo ?? []).some((n) => n > 0);
export interface MyoCfg { set: number; mini: number }
/** How many hard sets one logged set counts as for weekly volume: 1, or the myo setting plus a bonus per mini-set. */
export const setCredit = (s: SetLog, c: MyoCfg = { set: 1, mini: 0 }) => (isMyo(s) ? c.set + c.mini * (s.myo ?? []).filter((n) => n > 0).length : 1);
export const workedSets = (e: ExLog) => e.sets.filter(worked);

/** total load of a set in kg: the logged weight (negative for assistance) plus bodyweight share plus the implement's own weight */
export function kgLoad(e: ExLog, s: SetLog): number | null {
  if (s.weight == null) return null;
  const w = e.unit === "lb" ? s.weight * 0.45359 : s.weight;
  return w + (e.base ?? 0) + (e.bwf ?? 0) * (e.bw ?? 0);
}

/** estimated 1RM in kg for a logged exercise; pin loads have no absolute weight */
export function bestE1rm(e: ExLog): number | null {
  if (e.unit === "pin") return null;
  let best: number | null = null;
  for (const s of e.sets) {
    const w = kgLoad(e, s);
    if (w == null || w <= 0 || !worked(s)) continue;
    const v = est1rm(w, effReps(s));
    if (best == null || v > best) best = v;
  }
  return best;
}
export function topSet(e: ExLog): SetLog | null {
  let top: SetLog | null = null;
  for (const s of e.sets) {
    if (s.weight == null || !worked(s)) continue;
    if (!top || kgLoad(e, s)! > kgLoad(e, top)! || (kgLoad(e, s) === kgLoad(e, top) && s.reps! > top.reps!)) top = s;
  }
  return top;
}

export const PLATE_COLORS: Record<number, string> = { 25: "#e5483c", 20: "#3d7bff", 15: "#f2c230", 10: "#35b36b", 5: "#e9e7e0", 2.5: "#4a4f57", 1.25: "#9aa0a8", 0.5: "#cfd2d6" };
export function plateLoad(target: number, bar: number, plates: number[]) {
  let side = (target - bar) / 2;
  const out: number[] = [];
  if (side <= 0) return { out, rest: 0 };
  for (const p of [...plates].sort((a, b) => b - a)) { while (side + 1e-6 >= p) { out.push(p); side -= p; } }
  return { out, rest: +side.toFixed(2) };
}
export function warmups(work: number, inc: number) {
  if (!work || work < 20) return [];
  const steps: [number, number][] = formulas().warm?.length ? formulas().warm! : DEFAULT_WARM;
  return steps.map(([p, r]) => ({ weight: Math.max(inc, Math.round((work * p) / inc) * inc), reps: r }));
}
/** The calendar date on the device's clock. toISOString would give the UTC date, which is yesterday for a late night or early morning session. */
export { todayISO as isoDate } from "./calendar";

import type { ExLog, Session } from "../types";
import type { SetLog } from "../types";
import { fmtW, setCredit, worked, working, workedSets, type MyoCfg } from "./math";

const SPLIT = ["Upper 2", "Upper A (Mon)", "Upper 1 (Mon)", "Legs 1", "Lower 1", "Upper 3", "Legs 2", "Lower 2", "Upper 1", "Upper A", "Misc"];
export const mesoNum = (id: string) => Number(id.replace(/\D/g, "")) || 0;
export const orderKey = (s: Pick<Session, "meso" | "week" | "name" | "started"> & { date?: string | null }) => {
  const i = SPLIT.indexOf(s.name);
  // the date only breaks ties between sessions of one week, so it stays below 1
  const d = s.date ? ((Date.parse(s.date + "T12:00:00Z") / 864e5) % 1e5) / 1e5 : 0;
  return mesoNum(s.meso) * 1e9 + s.week * 1e6 + (s.started ? 5e5 : 0) + (i < 0 ? 9 : i) + (Number.isFinite(d) ? d : 0);
};
export const sortSessions = (xs: Session[]) => [...xs].sort((a, b) => orderKey(a) - orderKey(b));

/** the most recent earlier log of an exercise with real working sets */
/** `variant`, when given, keeps only logs of that variation, so a low bar squat is compared with the last low bar squat */
export function lastLog(exercise: string, sessions: Session[], before?: Session, variant?: string): ExLog | null {
  const pool = sortSessions(sessions.filter((s) => s.status === "done" || s.id !== before?.id)).filter((s) => !before || orderKey(s) < orderKey(before));
  for (let i = pool.length - 1; i >= 0; i--) {
    const e = pool[i].exercises.find((x) => x.exercise === exercise && (variant === undefined || x.variant === variant) && workedSets(x).length > 0);
    if (e) return e;
  }
  return null;
}
/** every earlier worked log of an exercise, newest first */
export function exHistory(exercise: string, sessions: Session[], before?: Session, variant?: string): ExLog[] {
  const pool = sortSessions(sessions.filter((s) => s.status === "done" || s.id !== before?.id)).filter((s) => !before || orderKey(s) < orderKey(before));
  const out: ExLog[] = [];
  for (let i = pool.length - 1; i >= 0; i--) { const e = pool[i].exercises.find((x) => x.exercise === exercise && (variant === undefined || x.variant === variant) && workedSets(x).length > 0); if (e) out.push(e); }
  return out;
}
export function repsText(s: { reps: number | null; myo: number[] }) {
  if (s.reps == null) return "";
  return String(s.reps) + s.myo.filter((m) => m > 0).map((m) => "+" + m).join("");
}
/** reps as shown to the lifter: 10+3 for myo-reps, L10 R9 for a one-sided set, in the order the sides were done */
export function repsLabel(s: SetLog) {
  if (!s.sides) return repsText(s);
  const a = { L: s.sides.l, R: s.sides.r }, order: ("L" | "R")[] = s.first === "R" ? ["R", "L"] : ["L", "R"];
  return order.map((k) => `${k}${a[k] ?? "-"}`).join(" ");
}
/** the sets logged so far for a coach watching: 60x8 60x7, one-sided sets as 20xL8/R9 */
export function setsLine(sets: SetLog[]) {
  return sets.filter(worked).map((s) => `${fmtW(s.weight) || "bw"}x${s.sides ? `${s.sides.l ?? "-"}/${s.sides.r ?? "-"}` : repsText(s)}`).join(" ");
}
/** the working sets of an exercise in one line, same-weight sets share the weight: 12x12,10,7+3+2 or 60x8,8 62.5x6 */
export function setsSummary(all: SetLog[]) {
  const sets = working(all);
  if (!sets.some((s) => s.reps != null)) return "";
  const groups: { w: number | null; reps: string[] }[] = [];
  for (const s of sets) {
    const t = s.reps == null ? "-" : s.sides ? `${s.sides.l ?? "-"}/${s.sides.r ?? "-"}` : repsText(s);
    const g = groups[groups.length - 1];
    if (g && g.w === s.weight) g.reps.push(t); else groups.push({ w: s.weight, reps: [t] });
  }
  return groups.map((g) => (g.w == null ? g.reps.join(",") : `${fmtW(g.w)}x${g.reps.join(",")}`)).join(" ");
}
export function parseReps(t: string): { reps: number | null; myo: number[] } | null {
  const v = t.trim();
  if (v === "") return { reps: null, myo: [] };
  if (!/^\d+(\+\d+)*$/.test(v)) return null;
  const [a, ...r] = v.split("+").map(Number);
  return { reps: a, myo: r };
}
/** hard sets per muscle for a week. A contributor earns its share of each set, so a bench set also counts a third toward triceps. */
export function setsPerMuscle(sessions: Session[], meso: string, week: number, weightsOf: (e: string) => [string, number][], myo?: MyoCfg) {
  const out: Record<string, number> = {};
  for (const s of sessions) {
    if (s.meso !== meso || s.week !== week) continue;
    for (const e of s.exercises) { const n = workedSets(e).reduce((a, x) => a + setCredit(x, myo), 0); if (n) for (const [m, f] of weightsOf(e.exercise)) out[m] = (out[m] ?? 0) + n * f; }
  }
  return out;
}
export const fmtSets = (n: number) => { const r = Math.round(n * 2) / 2; return Number.isInteger(r) ? String(r) : r.toFixed(1); };
export function sessionDate(s: Session, mesoStart: string | null, split: { day: string; session: string }[]): string | null {
  if (s.date) return s.date;
  if (!mesoStart) return null;
  const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const name = s.name === "Lower 1" ? "Legs 1" : s.name === "Lower 2" ? "Legs 2" : s.name;
  const row = split.find((x) => x.session === name);
  const start = new Date(mesoStart + "T12:00:00");
  const base = new Date(start); base.setDate(base.getDate() + (s.week - 1) * 7);
  const want = row ? days.indexOf(row.day) : base.getDay();
  const diff = (want - base.getDay() + 7) % 7;
  base.setDate(base.getDate() + diff);
  return base.toISOString().slice(0, 10);
}

/** Short label for a mesocycle chip: "PPL, block 3" becomes "Block 3". */
export const mesoLabel = (name: string) => { const t = name.includes(", ") ? name.slice(name.lastIndexOf(", ") + 2) : name; return t.charAt(0).toUpperCase() + t.slice(1); };

/** Seconds of rest after a set. The most specific choice wins: this exercise today, then the whole session, then the exercise's own setting, then the app setting. */
export function restFor(sess: Pick<Session, "rest">, ex: Pick<ExLog, "rest" | "exercise">, library: Record<string, { rest?: number } | undefined>, fallback: number): number {
  return ex.rest ?? sess.rest ?? library[ex.exercise]?.rest ?? fallback;
}

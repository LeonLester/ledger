import { cleanUrl } from "./url";
import type { Meso, PlanItem, PlanSession, PlanWeek } from "../types";

/** A program file: a mesocycle, optionally with the muscle of each exercise. Either the bare mesocycle or an object with it under `meso`. */
export interface ProgramFile { meso: Omit<Meso, "id" | "volTargets">; muscles: Record<string, string> }

function fail(where: string, why: string): never { throw new Error(`${where}: ${why}`); }
const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);
const str = (x: unknown, where: string, what: string): string => {
  if (typeof x !== "string" || !x.trim()) fail(where, `${what} is missing`);
  return (x as string).trim();
};
const optNum = (x: unknown, where: string, what: string): number | null => {
  if (x === undefined || x === null) return null;
  if (typeof x !== "number" || !Number.isFinite(x)) fail(where, `${what} must be a number`);
  return x as number;
};

function item(x: unknown, where: string): PlanItem {
  if (!isObj(x)) fail(where, "is not an exercise");
  const sets = x.sets;
  if (typeof sets !== "number" || !Number.isInteger(sets) || sets < 1 || sets > 50) fail(where, "sets must be a whole number from 1 to 50");
  const out: PlanItem = {
    letter: str(x.letter, where, "letter"),
    exercise: str(x.exercise, where, "exercise name"),
    sets: sets as number,
    repLo: optNum(x.repLo, where, "reps (low)"),
    repHi: optNum(x.repHi, where, "reps (high)"),
    rir: optNum(x.rir, where, "RIR"),
  };
  if (typeof x.desc === "string" && x.desc.trim()) out.desc = x.desc.trim();
  if (x.link !== undefined && x.link !== null && x.link !== "") { const l = cleanUrl(x.link); if (!l) fail(where, "link is not a web address"); out.link = l; }
  if (x.setsEnd !== undefined) out.setsEnd = optNum(x.setsEnd, where, "sets in the last week") ?? undefined;
  return out;
}

function session(x: unknown, where: string): PlanSession {
  if (!isObj(x)) fail(where, "is not a session");
  if (!Array.isArray(x.items)) fail(where, "has no exercise list");
  const name = str(x.name, where, "session name");
  const out: PlanSession = { name, items: (x.items as unknown[]).map((it, i) => item(it, `${where}, exercise ${i + 1}`)) };
  if (x.video !== undefined && x.video !== null && x.video !== "") { const v = cleanUrl(x.video); if (!v) fail(where, "video is not a web address"); out.video = v; }
  return out;
}

function week(x: unknown, i: number): PlanWeek {
  const where = `Week ${i + 1}`;
  if (!isObj(x)) fail(where, "is not a week");
  if (typeof x.week !== "number" || !Number.isInteger(x.week) || x.week < 1) fail(where, "has no week number");
  if (!Array.isArray(x.sessions) || x.sessions.length === 0) fail(where, "has no sessions");
  return { week: x.week as number, sessions: (x.sessions as unknown[]).map((s, j) => session(s, `${where}, session ${j + 1}`)) };
}

/**
 * Reads a program file from the coach's workbook or from Ledger's own program export.
 * Returns the mesocycle without an id (the store gives it one) and the muscles to add to the library.
 * Throws an Error that says which week, session or exercise is wrong.
 */
export function parseProgramFile(text: string): ProgramFile {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { throw new Error("This file is not JSON."); }
  const root = isObj(raw) && isObj(raw.meso) ? raw.meso : raw;
  if (!isObj(root)) throw new Error("This file has no program in it.");
  const name = str(root.name, "Program", "name");
  if (!Array.isArray(root.weeks) || root.weeks.length === 0) throw new Error("Program: it has no weeks.");
  const weeks = root.weeks.map((w, i) => week(w, i));
  const muscles: Record<string, string> = {};
  if (isObj(raw) && isObj(raw.library)) {
    for (const [ex, m] of Object.entries(raw.library)) if (ex.trim() && typeof m === "string" && m.trim()) muscles[ex.trim()] = m.trim();
  }
  const meso: ProgramFile["meso"] = { name, weeks };
  if (typeof root.flexible === "boolean") meso.flexible = root.flexible;
  if (typeof root.cycle === "number" && Number.isInteger(root.cycle) && root.cycle >= 2 && root.cycle <= 14) meso.cycle = root.cycle;
  if (typeof root.deload === "boolean") meso.deload = root.deload;
  return { meso, muscles };
}

/** A file of finished sessions to put in a client's log: each set has a weight and reps, either may be blank. */
export interface LogFile { meso: string; sessions: { id: string; week: number; name: string; exercises: { letter: string; exercise: string; sets: { weight: number | null; reps: number | null }[] }[] }[] }

/** Reads a log file. Throws an Error that names the session or exercise that is wrong. */
export function parseLogFile(text: string): LogFile {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { throw new Error("This file is not JSON."); }
  if (!isObj(raw)) throw new Error("This file has no sessions in it.");
  const meso = str(raw.meso, "Log file", "program name");
  if (!Array.isArray(raw.sessions) || raw.sessions.length === 0) throw new Error("Log file: it has no sessions.");
  if (raw.sessions.length > 60) throw new Error("Log file: at most 60 sessions at a time.");
  const sessions = raw.sessions.map((s, i) => {
    const where = `Session ${i + 1}`;
    if (!isObj(s)) fail(where, "is not a session");
    if (typeof s.week !== "number" || !Number.isInteger(s.week) || s.week < 1 || s.week > 30) fail(where, "has no week number from 1 to 30");
    if (!Array.isArray(s.exercises) || s.exercises.length === 0) fail(where, "has no exercises");
    const name = str(s.name, where, "session name");
    const exercises = (s.exercises as unknown[]).map((e, j) => {
      const at = `${where}, exercise ${j + 1}`;
      if (!isObj(e)) fail(at, "is not an exercise");
      if (!Array.isArray(e.sets)) fail(at, "has no sets");
      const sets = (e.sets as unknown[]).map((x, k) => {
        if (!isObj(x)) fail(`${at}, set ${k + 1}`, "is not a set");
        const w = optNum(x.weight, `${at}, set ${k + 1}`, "weight");
        const r = optNum(x.reps, `${at}, set ${k + 1}`, "reps");
        if (w !== null && (w < 0 || w > 2000)) fail(`${at}, set ${k + 1}`, "weight is out of range");
        if (r !== null && (r < 0 || r > 200)) fail(`${at}, set ${k + 1}`, "reps are out of range");
        return { weight: w, reps: r };
      });
      return { letter: str(e.letter, at, "letter"), exercise: str(e.exercise, at, "exercise name"), sets };
    });
    return { id: str(s.id, where, "id"), week: s.week as number, name, exercises };
  });
  return { meso, sessions };
}

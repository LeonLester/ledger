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
  if (x.setsEnd !== undefined) out.setsEnd = optNum(x.setsEnd, where, "sets in the last week") ?? undefined;
  return out;
}

function session(x: unknown, where: string): PlanSession {
  if (!isObj(x)) fail(where, "is not a session");
  if (!Array.isArray(x.items)) fail(where, "has no exercise list");
  const name = str(x.name, where, "session name");
  return { name, items: (x.items as unknown[]).map((it, i) => item(it, `${where}, exercise ${i + 1}`)) };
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
  if (typeof root.deload === "boolean") meso.deload = root.deload;
  return { meso, muscles };
}

import type { ExerciseDef, Unit } from "../types";
import { defaultIncrement } from "./math";
import { suggestContrib } from "./muscles";

/** What a batch edit changes. A field left out stays as it is on every exercise. */
export interface BatchPatch {
  muscle?: string;
  /** add: set these shares, keep the rest. replace: only these. remove: take these muscles off. clear: none left. suggest: the usual ones for the exercise name, only where there is a suggestion */
  secondary?: { mode: "add" | "replace" | "remove" | "clear" | "suggest"; rows: { m: string; f: number }[] };
  uni?: boolean;
  unit?: Unit;
  increment?: number;
  /** 0 clears it */ bwf?: number;
  /** 0 clears it */ base?: number;
  /** 0 clears it */ rest?: number;
}

/** One exercise with the batch applied. Pure: the input is left alone. */
export function applyBatch(def: ExerciseDef, p: BatchPatch): ExerciseDef {
  const d: ExerciseDef = { ...def };
  if (p.muscle?.trim()) d.muscle = p.muscle.trim();
  if (p.secondary) {
    const rows = p.secondary.rows.filter((r) => r.m.trim());
    let c: Record<string, number> = { ...(def.contrib ?? {}) };
    if (p.secondary.mode === "clear") c = {};
    else if (p.secondary.mode === "suggest") c = suggestContrib(def.name, d.muscle) ?? c;
    else if (p.secondary.mode === "replace") c = Object.fromEntries(rows.map((r) => [r.m.trim(), r.f]));
    else if (p.secondary.mode === "add") for (const r of rows) c[r.m.trim()] = r.f;
    else for (const r of rows) delete c[r.m.trim()];
    delete c[d.muscle]; // the primary muscle never counts twice
    if (Object.keys(c).length) d.contrib = c; else delete d.contrib;
  } else if (d.contrib && d.muscle !== def.muscle) {
    const c = { ...d.contrib }; delete c[d.muscle];
    if (Object.keys(c).length) d.contrib = c; else delete d.contrib;
  }
  if (p.uni !== undefined) { if (p.uni) d.uni = true; else delete d.uni; }
  if (p.unit) { d.unit = p.unit; if (def.increment === defaultIncrement(def.unit)) d.increment = defaultIncrement(p.unit); } // a step left at its default follows the unit
  if (p.increment != null && p.increment > 0) d.increment = p.increment;
  if (p.bwf != null) { if (p.bwf > 0) d.bwf = p.bwf; else delete d.bwf; }
  if (p.base != null) { if (p.base > 0) d.base = p.base; else delete d.base; }
  if (p.rest != null) { if (p.rest > 0) d.rest = p.rest; else delete d.rest; }
  return { ...d, guessed: false };
}

import type { ExerciseDef, ExTimer, PlanItem } from "../types";

/** How a mobility exercise is prescribed: a hold of some length, timed steps (PNF), or reps with a pause at the end. */
export type MobMode = "hold" | "steps" | "reps";

const MOBILE = /mobility|stretch/i;

/** A mobility exercise has no load and no effort rating. The plan row says so; failing that, the exercise's muscle does. */
export function isMobility(def: Pick<ExerciseDef, "muscle"> | undefined, item: Pick<PlanItem, "kind"> | undefined): boolean {
  if (item?.kind) return item.kind === "mobility";
  return !!def && MOBILE.test(def.muscle);
}

export const holdTimer = (sec: number): ExTimer => ({ prep: 5, rounds: 1, steps: [{ label: "Hold", sec }] });

/** The mode a mobility row follows. The plan row's choice wins, then whatever it has filled in. */
export function mobMode(item: Pick<PlanItem, "mob" | "timer" | "hold"> | undefined, defTimer?: ExTimer): MobMode {
  if (item?.mob) return item.mob;
  if (item?.timer || (!item?.hold && defTimer)) return "steps";
  if (item?.hold) return "hold";
  return "reps";
}

/** The timer to run for one set of a mobility exercise in this mode, or nothing for reps. */
export function mobTimer(mode: MobMode, item: Pick<PlanItem, "timer" | "hold"> | undefined, own: ExTimer | undefined, defTimer: ExTimer | undefined): ExTimer | undefined {
  if (mode === "hold") return item?.hold ? holdTimer(item.hold) : undefined;
  if (mode === "steps") return own ?? item?.timer ?? defTimer;
  return undefined;
}

/** One line for the exercise: what to do. */
export function mobLine(mode: MobMode, item: PlanItem | undefined, timer: ExTimer | undefined): string {
  if (mode === "hold") return item?.hold ? `${item.sets} x hold ${item.hold} s` : "";
  if (mode === "steps") return timer ? `${item?.sets ?? 1} x ${timer.rounds} rounds of ${timer.steps.map((s) => `${s.sec} s ${s.label.toLowerCase()}`).join(", ")}` : "";
  const reps = item?.repLo ? (item.repHi && item.repHi !== item.repLo ? `${item.repLo} to ${item.repHi}` : `${item.repLo}`) : "";
  return `${item?.sets ?? ""} x ${reps} reps${item?.pause ? `, pause ${item.pause} s at the end` : ""}`.trim();
}

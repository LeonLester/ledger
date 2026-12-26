import type { Meso, SavedTemplate, Seed } from "../types";
import type { Generated } from "../data/templates";

/** A deep copy of a block's plan with no id, start date or owner, ready to become a new program or a template. */
export function planOf(meso: Meso): Omit<Meso, "id" | "start"> {
  const { id: _id, start: _start, ...rest } = JSON.parse(JSON.stringify(meso)) as Meso & { athleteId?: string };
  const { athleteId: _a, ...plan } = rest as typeof rest & { athleteId?: string };
  return plan;
}

/** "Upper Lower" becomes "Upper Lower (copy)", and a copy of a copy stays "(copy)". */
export const copyName = (name: string) => (/\(copy\)$/.test(name) ? name : `${name} (copy)`);

/** The program builder input for a new program made from a saved plan. Its start date is left out so it begins today. */
export function fromPlan(plan: Omit<Meso, "id" | "start">, id: string, split: Seed["split"], name: string, muscles: Record<string, string>): Generated {
  return { meso: { ...(JSON.parse(JSON.stringify(plan)) as Omit<Meso, "id" | "start">), id, name }, split, muscles };
}

export function makeTemplate(meso: Meso, name: string, split: Seed["split"], muscleOf: (ex: string) => string, now: number): SavedTemplate {
  const plan = planOf(meso);
  const muscles: Record<string, string> = {};
  for (const w of plan.weeks) for (const s of w.sessions) for (const it of s.items) muscles[it.exercise] = muscleOf(it.exercise);
  return { id: `t${now.toString(36)}`, name: name.trim().slice(0, 60) || meso.name, meso: plan, split: JSON.parse(JSON.stringify(split)), muscles, saved: now };
}

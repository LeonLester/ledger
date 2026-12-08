import type { ExerciseDef, Meso, Settings } from "../types";
import type { Generated } from "../data/templates";
import { CAT } from "../data/catalog";
import { defaultIncrement } from "./math";
import { guessMuscle } from "./muscles";
import { mesoNum } from "./selectors";

type Library = Record<string, ExerciseDef>;

/**
 * What it takes to make a program the active one: the new block, the exercises it adds to the library, the split and the settings that point at it.
 * Pure, so the app and the server make the same change.
 */
export function activateProgram(have: { mesoIds: string[]; library: Library; settings: Settings }, build: (id: string) => Generated, today: string) {
  const id = `m${Math.max(0, ...have.mesoIds.map(mesoNum)) + 1}`;
  const g = build(id);
  const library = { ...have.library } as Library;
  for (const w of g.meso.weeks) for (const sess of w.sessions) for (const it of sess.items) {
    if (library[it.exercise]) continue;
    const base = CAT[it.exercise.replace(/ \(T2\)$/, "")];
    library[it.exercise] = { name: it.exercise, muscle: g.muscles?.[it.exercise] ?? base?.muscle ?? guessMuscle(it.exercise), unit: "kg", increment: base?.inc ?? defaultIncrement("kg") };
  }
  const meso = { ...g.meso, start: g.meso.start ?? today, athleteId: have.settings.athleteId } as Meso & { athleteId: string };
  const settings: Settings = { ...have.settings, activeMeso: id, week: 1, onboarded: true, mode: g.mode ?? have.settings.mode, effort: g.effort ?? have.settings.effort, tms: g.tms ?? have.settings.tms };
  return { id, meso, library, split: g.split, settings };
}

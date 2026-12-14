import type { ExerciseDef, MachineVariant, Meso, Session } from "../types";

/** one entry to fold into the base exercise, and the name it gets there: "Low bar squat" becomes the variation "Low bar" */
export interface MergePart { from: string; name: string }
export interface MergeResult<M extends Meso = Meso> {
  library: Record<string, ExerciseDef>;
  mesos: M[];
  sessions: Session[];
  /** how much changed, for the preview */
  counts: { exercises: number; logs: number; sets: number; plans: number };
}

const words = (s: string) => s.trim().split(/\s+/).filter(Boolean);
const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

/**
 * Groups of library exercises that look like one lift done in different ways: they share the same last word
 * ("High bar squat", "Low bar squat") or the same name before a bracket ("Row (barbell)", "Row (cable)").
 * Returns the suggested base name and each part with the variation name it would get.
 */
export function suggestMerges(library: Record<string, ExerciseDef>): { base: string; parts: MergePart[] }[] {
  const names = Object.keys(library);
  const groups = new Map<string, MergePart[]>();
  const add = (base: string, part: MergePart) => {
    const key = base.toLowerCase();
    const g = groups.get(key) ?? [];
    if (!g.some((p) => p.from === part.from)) g.push(part);
    groups.set(key, g);
  };
  for (const n of names) {
    const paren = /^(.+?)\s*\(([^)]+)\)\s*$/.exec(n);
    if (paren && !/\bT2\b/.test(paren[2])) { add(paren[1], { from: n, name: cap(paren[2]) }); continue; }
    const w = words(n);
    if (w.length >= 2) add(w[w.length - 1], { from: n, name: cap(w.slice(0, -1).join(" ").toLowerCase()) });
  }
  const out: { base: string; parts: MergePart[] }[] = [];
  for (const [key, parts] of groups) {
    if (parts.length < 2) continue;
    // the plain lift ("Squat") joins its own group as the standard variation
    const plain = names.find((n) => n.toLowerCase() === key);
    const all = plain && !parts.some((p) => p.from === plain) ? [{ from: plain, name: "Standard" }, ...parts] : parts;
    // same muscle only: a "Curl" of arm and leg are not one lift
    const muscle = library[all[0].from]?.muscle;
    const same = all.filter((p) => library[p.from]?.muscle === muscle);
    if (same.length < 2) continue;
    out.push({ base: plain ?? cap(key), parts: same });
  }
  return out.sort((a, b) => a.base.localeCompare(b.base));
}

const uid = (taken: Set<string>) => {
  let id = "";
  do id = "v" + Math.random().toString(36).slice(2, 8); while (taken.has(id));
  taken.add(id);
  return id;
};

/**
 * Folds several library exercises into one base exercise with variations. Every logged set stays; the sessions and plan rows
 * that named an old exercise now name the base and carry the variation. Pure: returns new data and leaves the input alone.
 */
export function mergeVariants<M extends Meso>(library: Record<string, ExerciseDef>, mesos: M[], sessions: Session[], base: string, parts: MergePart[]): MergeResult<M> {
  const from = new Map(parts.map((p) => [p.from, p.name.trim() || p.from]));
  const lib: Record<string, ExerciseDef> = { ...library };
  const first = library[parts[0]?.from];
  const baseDef: ExerciseDef = { ...(library[base] ?? first), name: base };
  const variants: MachineVariant[] = [...(baseDef.variants ?? [])];
  const taken = new Set(variants.map((v) => v.id));
  const idOf = new Map<string, string>();
  for (const p of parts) {
    const name = from.get(p.from)!;
    const same = variants.find((v) => v.machine.toLowerCase() === name.toLowerCase() && !v.brand && !v.gym && !v.label);
    if (same) { idOf.set(p.from, same.id); continue; }
    const d = library[p.from];
    const differs = d && (d.bwf !== baseDef.bwf || d.base !== baseDef.base || JSON.stringify(d.ma) !== JSON.stringify(baseDef.ma));
    const id = uid(taken);
    variants.push({ id, machine: name, ...(differs ? { load: { bwf: d.bwf, base: d.base, ma: d.ma } } : {}), ...(d?.note ? { note: d.note } : {}) });
    idOf.set(p.from, id);
  }
  for (const p of parts) if (p.from !== base) delete lib[p.from];
  // the base is one-sided only when every part is
  const merged: ExerciseDef = { ...baseDef, variants };
  if (parts.every((p) => library[p.from]?.uni)) merged.uni = true; else delete merged.uni;
  lib[base] = merged;

  const counts = { exercises: parts.length, logs: 0, sets: 0, plans: 0 };
  const outSessions = sessions.map((s) => {
    let touched = false;
    const exercises = s.exercises.map((e) => {
      const vid = idOf.get(e.exercise);
      if (!vid) return e;
      touched = true; counts.logs++; counts.sets += e.sets.length;
      return { ...e, exercise: base, variant: vid };
    });
    return touched ? { ...s, exercises } : s;
  });
  const outMesos = mesos.map((m) => {
    let touched = false;
    const weeks = m.weeks.map((w) => ({
      ...w,
      sessions: w.sessions.map((s) => ({
        ...s,
        items: s.items.map((it) => {
          const vid = idOf.get(it.exercise);
          if (!vid) return it;
          touched = true; counts.plans++;
          return { ...it, exercise: base, variant: vid };
        }),
      })),
    }));
    return touched ? { ...m, weeks } : m;
  });
  return { library: lib, mesos: outMesos, sessions: outSessions, counts };
}

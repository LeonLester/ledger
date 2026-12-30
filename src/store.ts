import { resetHr, summarize, useHr } from "./lib/hr";
import { create } from "zustand";
import { db } from "./db";
import { markAllDirty, resetRemote } from "./sync";
import { setFormulas } from "./lib/formulas";
import baseJson from "./data/seed-base.json";
import { cancelRest, primeAlarm, scheduleRest, setRestNotify, setRestTone } from "./native";
import { joinPrev, linkPrev, moveGroup, relabel, runs, setMuscleColors } from "./lib/groups";
import type { Adjustment, BodyLog, BodyWeight, ExerciseDef, Pain, ExLog, Feedback, Meso, Seed, Routine, SavedTemplate, Session, Settings, SetLog, TimedBlock, Unit } from "./types";
import { activateProgram } from "./lib/activate";
import { mergeBody, type BodyKey } from "./lib/body";
import { defaultIncrement, isoDate, uid, worked, working } from "./lib/math";
import { coarse, guessMuscle, suggestContrib } from "./lib/muscles";
import { effectiveSessions, feedbackDelta, gateByStrength, mrvFor, strengthTrend, suggestTarget, weekTarget } from "./lib/progression";
import { exHistory, lastLog, mesoNum, restFor } from "./lib/selectors";
import { pickVariant, withVariant } from "./lib/mech";
import { mergeVariants, type MergePart, type MergeResult } from "./lib/variants";
import { CAT, LIFT_NAME } from "./data/catalog";
import { sampleYear } from "./data/sampleYear";
import { buildFitNotes, parseFitNotes, FN_MESO, FN_PREFIX, type FnSummary } from "./lib/fitnotes";
import { TEMPLATES } from "./data/templates";
import { copyName, fromPlan, makeTemplate } from "./lib/clone";
import type { Generated } from "./data/templates";
import { cleanSchedule, EMPTY, type Schedule } from "./lib/calendar";

const seed = baseJson as unknown as Pick<Seed, "targets" | "landmarks" | "split">;
/** The sample history is large, so it is fetched only when someone loads it. */
const fullSeed = async () => (await import("./data/seed.json")).default as unknown as Seed;
const ATHLETE = "me";
const DEFAULTS: Settings = {
  athleteId: ATHLETE, mode: "feedback", unit: "kg", bar: 20, plates: [25, 20, 15, 10, 5, 2.5, 1.25], restSec: 150,
  theme: "auto", mesoStart: null, activeMeso: "m3", week: 1, effort: "rir",
};

/** standard exercises are always available to add or swap in */
function ensureCatalog(lib: Record<string, ExerciseDef>) {
  const out = { ...lib };
  const add = (name: string, base: string) => {
    const c = CAT[base];
    if (c && !out[name]) out[name] = { name, muscle: c.muscle, unit: c.unit ?? "kg", increment: c.inc ?? defaultIncrement("kg") };
  };
  for (const n of Object.keys(CAT)) add(n, n);
  for (const n of Object.values(LIFT_NAME)) add(n + " (T2)", n);
  return out;
}

interface State {
  ready: boolean; settings: Settings; mesos: Meso[]; sessions: Session[]; feedback: Feedback[]; adjustments: Adjustment[];
  bodyweight: BodyWeight[]; body: BodyLog[]; pains: Pain[]; library: Record<string, ExerciseDef>; targets: Seed["targets"]; landmarks: Seed["landmarks"]; split: Seed["split"];
  routines: Routine[];
  /** where the lifter moved planned workouts, and the workouts added to a day */ schedule: Schedule;
  openSession: string | null; update: import("./native").UpdateInfo | null; updateNote: string; rest: { until: number; total: number } | null; toast: string | null;
  init(): Promise<void>;
  clear(): void;
  saveSplit(split: Seed["split"]): void;
  addLibrary(names: string[]): void;
  sheetSets(mesoId: string, week: number, name: string, exercise: string, sets: SetLog[]): void;
  saveMeso(meso: Meso): void;
  /** adds a program from a file as a new mesocycle; it does not become the active block. Returns its id. */
  importProgram(file: { meso: Omit<Meso, "id">; muscles: Record<string, string> }): Promise<string>;
  deleteMeso(id: string): void;
  loadSample(): Promise<void>;
  createProgram(build: (id: string) => Generated): Promise<void>;
  loadSampleYear(templateId: string): Promise<void>;
  /** add a FitNotes history as finished sessions in its own meso; running it again replaces the previous import */
  importFitNotes(csv: string): Promise<FnSummary>;
  setSettings(p: Partial<Settings>): void;
  avatar: string | null;
  setAvatar(url: string | null): void;
  muscleOf(ex: string): string;
  /** [muscle, share of a set] for an exercise: the primary muscle at 1, then its contributors */
  weightsOf(ex: string): [string, number][];
  /** bodyweight and base-weight fields copied onto a new logged exercise */
  extrasOf(ex: string, variant?: string): Pick<ExLog, "bwf" | "base" | "bw">;
  suggestAllContrib(): number;
  startSession(week: number, name: string): string;
  /** an out-of-program session in a week, optionally standing in for a planned one */
  addExtraSession(week: number, name: string, replaces?: string): string;
  /** a cardio, mobility or interval session: blocks on a clock instead of exercises with sets */
  addTimedSession(week: number, name: string, blocks: TimedBlock[], replaces?: string): string;
  setBlocks(sessionId: string, blocks: TimedBlock[]): void;
  saveRoutines(list: Routine[]): void;
  templates: SavedTemplate[];
  saveTemplates(list: SavedTemplate[]): void;
  /** a new active program that is a copy of this one, with no logs */
  duplicateProgram(mesoId: string): Promise<void>;
  saveAsTemplate(mesoId: string, name: string): void;
  startFromTemplate(templateId: string, name?: string): Promise<void>;
  saveSchedule(s: Schedule): void;
  closeSession(): void;
  updateEx(sessionId: string, idx: number, fn: (e: ExLog) => ExLog): void;
  toggleSet(sessionId: string, exIdx: number, setIdx: number): void;
  addExercise(sessionId: string, name: string, link?: boolean): void;
  linkExercise(sessionId: string, idx: number, link: boolean): void;
  /** makes the exercise part of the set above it (A1.1, A1.2), or splits it off as a set of its own */
  joinExercise(sessionId: string, idx: number, join: boolean): void;
  /** moves the exercise group (a superset moves whole) that contains idx one group up or down; letters stay as planned */
  moveGroup(sessionId: string, idx: number, dir: -1 | 1): void;
  /** drops one exercise from this session only; the plan and the library are not touched */
  removeFromSession(sessionId: string, idx: number): void;
  setSessionNote(sessionId: string, note: string): void;
  /** seconds of rest after each set for the whole session, or undefined to use the app setting */
  setSessionRest(sessionId: string, sec: number | undefined): void;
  removeExercise(name: string): void;
  /** fold library exercises into one with variations; returns an undo that puts everything back */
  mergeVariations(base: string, parts: MergePart[]): { counts: MergeResult["counts"]; undo: () => Promise<void> };
  renameExercise(from: string, to: string): boolean;
  finishSession(id: string, fb: Record<string, { pump: number; workload: number }>): void;
  reopenSession(id: string): void;
  deleteSession(id: string): void;
  setSoreness(fbId: string, soreness: number): void;
  resolveFeedback(fbId: string, accept: boolean): void;
  addBodyweight(kg: number, date?: string): void;
  /** note or clear today's (or another day's) body numbers; weight also goes to the bodyweight list used for relative strength */
  saveBody(date: string, patch: Partial<Record<BodyKey, number | null>> & { note?: string | null }): void;
  savePain(p: Omit<Pain, "athleteId" | "updated" | "id"> & { id?: string }): string;
  deletePain(id: string): void;
  applyMealcost(list: { date: string; kg: number }[]): number;
  setExercise(name: string, patch: Partial<ExerciseDef>): void;
  /** change many library exercises at once; returns an undo */
  editExercises(names: string[], fn: (d: ExerciseDef) => ExerciseDef): { count: number; undo: () => void };
  /** remove many library exercises at once; returns an undo */
  removeExercises(names: string[]): { count: number; undo: () => void };
  startRest(sec?: number): void; stopRest(): void; say(msg: string): void;
  exportAll(): Promise<string>; importAll(json: string): Promise<void>; resetAll(): Promise<void>;
}

const persistSession = (s: Session) => void db.sessions.put(s);

export const useStore = create<State>((set, get) => ({
  avatar: null, ready: false, settings: DEFAULTS, mesos: [], sessions: [], feedback: [], adjustments: [], bodyweight: [], body: [], pains: [],
  library: {}, targets: seed.targets, landmarks: seed.landmarks, split: [], routines: [], templates: [], schedule: EMPTY, openSession: null, update: null, updateNote: "", rest: null, toast: null,

  clear() { setMuscleColors(undefined); set({ avatar: null, ready: false, settings: DEFAULTS, mesos: [], sessions: [], feedback: [], adjustments: [], bodyweight: [], body: [], pains: [], library: {}, split: [], routines: [], templates: [], schedule: EMPTY, openSession: null, rest: null }); },
  saveSplit(split) { set({ split }); void db.kv.put({ key: "split", value: split }); },
  addLibrary(names) {
    const lib = { ...get().library }; let n = 0;
    for (const name of names) {
      if (!name || lib[name]) continue;
      const base = CAT[name.replace(/ \(T2\)$/, "")];
      { const muscle = base?.muscle ?? guessMuscle(name); const contrib = suggestContrib(name, muscle); lib[name] = { name, muscle, unit: base?.unit ?? "kg", increment: base?.inc ?? defaultIncrement("kg"), ...(contrib ? { contrib } : {}) }; n++; }
    }
    if (n) { set({ library: lib }); void db.kv.put({ key: "library", value: lib }); }
  },
  /** Spreadsheet-style entry: replaces the sets of one exercise in a session, creating the session as logged when it does not exist. */
  sheetSets(mesoId, week, name, exercise, sets) {
    const { sessions, mesos, settings, library } = get();
    const id = `${mesoId}w${week}-${name}`;
    const found = sessions.find((s) => s.id === id);
    const planned = mesos.find((m) => m.id === mesoId)?.weeks.find((w) => w.week === week)?.sessions.find((s) => s.name === name);
    const fresh = (): Session => ({ id, athleteId: settings.athleteId, meso: mesoId, week, name, date: null, status: "done", exercises: [], finished: Date.now() });
    const base = found ?? fresh();
    const has = base.exercises.some((e) => e.exercise === exercise);
    const plannedItem = planned?.items.find((i) => i.exercise === exercise);
    const exercises = has ? base.exercises.map((e) => (e.exercise === exercise ? { ...e, sets } : e))
      : [...base.exercises, { letter: plannedItem?.letter ?? String.fromCharCode(65 + base.exercises.length), exercise, ...(plannedItem?.filler ? { filler: true } : {}), ...(library[exercise]?.uni || plannedItem?.uni ? { uni: true } : {}), unit: library[exercise]?.unit ?? "kg", rir: plannedItem?.rir ?? null, note: null, sets, ...get().extrasOf(exercise) } as ExLog];
    const next: Session = { ...base, exercises: exercises.filter((e) => e.sets.length > 0 || e.exercise !== exercise) };
    set({ sessions: found ? sessions.map((s) => (s.id === id ? next : s)) : [...sessions, next] });
    persistSession(next);
  },
  saveMeso(meso) {
    const row = { ...meso, athleteId: get().settings.athleteId };
    set({ mesos: get().mesos.some((m) => m.id === meso.id) ? get().mesos.map((m) => (m.id === meso.id ? row : m)) : [...get().mesos, row] });
    void db.mesos.put(row);
  },
  async importProgram({ meso, muscles }) {
    const { mesos, library, settings } = get();
    const id = `m${Math.max(0, ...mesos.map((m) => mesoNum(m.id))) + 1}`;
    const lib = { ...library };
    for (const w of meso.weeks) for (const sess of w.sessions) for (const it of sess.items) {
      if (lib[it.exercise]) continue;
      const base = CAT[it.exercise.replace(/ \(T2\)$/, "")];
      const muscle = muscles[it.exercise] ?? base?.muscle ?? guessMuscle(it.exercise);
      lib[it.exercise] = { name: it.exercise, muscle, unit: base?.unit ?? "kg", increment: base?.inc ?? defaultIncrement("kg") };
    }
    const row = { ...meso, id, athleteId: settings.athleteId };
    await db.mesos.put(row);
    await db.kv.put({ key: "library", value: lib });
    set({ mesos: [...mesos, row], library: lib });
    return id;
  },
  deleteMeso(id) { set({ mesos: get().mesos.filter((m) => m.id !== id) }); void db.mesos.delete(id); },

  async init() {
    let st = await db.settings.get("main");
    if (!st) {
      await db.settings.put({ ...DEFAULTS, onboarded: false, key: "main" });
      st = await db.settings.get("main");
    } else if (st.onboarded === undefined) {
      st = { ...st, onboarded: true };
      await db.settings.put(st);
    }
    const [mesos, sessions, feedback, adjustments, bodyweight, body, pains, lib, sp] = await Promise.all([
      db.mesos.toArray(), db.sessions.toArray(), db.feedback.toArray(), db.adjustments.toArray(), db.bodyweight.toArray(), db.body.toArray(), db.pains.toArray(), db.kv.get("library"), db.kv.get("split"),
    ]);
    const av = await db.kv.get("avatar");
    const rt = await db.kv.get("routines");
    const tp = await db.kv.get("templates");
    const sc = await db.kv.get("schedule");
    mesos.sort((a, b) => mesoNum(a.id) - mesoNum(b.id));
    const { key: _k, ...loaded } = st as Settings & { key: string };
    let settings: Settings = loaded;
    // repair a settings row that points at a block or week that does not exist, which would leave Train, Plan and Volume empty
    if (mesos.length) {
      const m = mesos.find((x) => x.id === settings.activeMeso) ?? [...mesos].sort((a, b) => mesoNum(b.id) - mesoNum(a.id))[0];
      const weeks = m.weeks.map((w) => w.week);
      const week = weeks.includes(settings.week) ? settings.week : weeks[0];
      if (m.id !== settings.activeMeso || week !== settings.week) { settings = { ...settings, activeMeso: m.id, week }; await db.settings.put({ ...settings, key: "main" }); }
    }
    const stored = (lib?.value as Record<string, ExerciseDef>) ?? {};
    const library = ensureCatalog(stored);
    if (Object.keys(library).length !== Object.keys(stored).length) void db.kv.put({ key: "library", value: library });
    setFormulas(settings.fx);
    setMuscleColors(settings.muscleColors);
    set({ avatar: typeof av?.value === "string" ? av.value : null, routines: Array.isArray(rt?.value) ? (rt.value as Routine[]) : [], templates: Array.isArray(tp?.value) ? (tp.value as SavedTemplate[]) : [], schedule: cleanSchedule(sc?.value), ready: true, settings, mesos, sessions, feedback, adjustments, bodyweight, body: body.sort((a, b) => a.date.localeCompare(b.date)), pains, library, split: (sp?.value as Seed["split"]) ?? (settings.onboarded && mesos.length ? seed.split : []) });
  },

  /** Three real mesocycles of logged training, for exploring the app. */
  /** A year of generated training for one split. Replaces the current program and logs. */
  async loadSampleYear(templateId) {
    const t = TEMPLATES.find((x) => x.id === templateId);
    if (!t) return;
    const y = sampleYear(t);
    const lib: Record<string, ExerciseDef> = {};
    for (const n of y.exercises) { const c = CAT[n]; lib[n] = { name: n, muscle: c?.muscle ?? guessMuscle(n), unit: "kg", increment: c?.inc ?? defaultIncrement("kg") }; }
    await db.transaction("rw", [db.settings, db.mesos, db.sessions, db.kv, db.feedback, db.adjustments, db.bodyweight], async () => {
      await Promise.all([db.mesos.clear(), db.sessions.clear(), db.feedback.clear(), db.adjustments.clear(), db.bodyweight.clear()]);
      await db.mesos.bulkPut(y.mesos.map((m) => ({ ...m, athleteId: ATHLETE })));
      await db.sessions.bulkPut(y.sessions.map((s) => ({ ...s, athleteId: ATHLETE, status: "done" as const })));
      await db.bodyweight.bulkPut(y.bodyweight.map((b) => ({ ...b, athleteId: ATHLETE })));
      await db.kv.put({ key: "library", value: lib });
      await db.kv.delete("schedule");
      await db.kv.put({ key: "split", value: y.split });
      await db.settings.put({ ...DEFAULTS, week: y.week, activeMeso: y.activeMeso, mesoStart: y.start, onboarded: true, key: "main" });
    });
    await markAllDirty();
    await get().init();
  },

  async importFitNotes(csv) {
    const { mesos, sessions, library } = get();
    const old = mesos.find((m) => m.name === FN_MESO);
    const id = old?.id ?? `m${Math.max(0, ...mesos.map((m) => mesoNum(m.id))) + 1}`;
    const b = buildFitNotes(parseFitNotes(csv), library, { athleteId: ATHLETE, mesoId: id });
    const drop = sessions.filter((s) => s.id.startsWith(FN_PREFIX) && s.meso === id).map((s) => s.id);
    await db.transaction("rw", [db.mesos, db.sessions, db.kv], async () => {
      if (drop.length) await db.sessions.bulkDelete(drop);
      await db.mesos.put({ ...b.meso, athleteId: ATHLETE });
      await db.sessions.bulkPut(b.sessions);
      await db.kv.put({ key: "library", value: { ...library, ...b.library } });
    });
    await markAllDirty();
    await get().init();
    return b.summary;
  },

  async loadSample() {
    const seed = await fullSeed();
    const sessions: Session[] = seed.sessions.map((s) => ({ ...s, athleteId: ATHLETE, status: "done" as const }));
    const maxWeek = Math.max(...sessions.filter((s) => s.meso === DEFAULTS.activeMeso).map((s) => s.week));
    await db.transaction("rw", [db.settings, db.mesos, db.sessions, db.kv, db.feedback, db.adjustments, db.bodyweight], async () => {
      await Promise.all([db.mesos.clear(), db.sessions.clear(), db.feedback.clear(), db.adjustments.clear(), db.bodyweight.clear()]);
      await db.mesos.bulkPut(seed.mesos.map((m) => ({ ...m, athleteId: ATHLETE })));
      await db.sessions.bulkPut(sessions);
      const lib: Record<string, ExerciseDef> = {};
      for (const [name, m] of Object.entries(seed.library)) {
        const muscle = m === "Unknown" ? guessMuscle(name) : m;
        lib[name] = { name, muscle, unit: "kg", increment: defaultIncrement("kg"), guessed: m === "Unknown" };
      }
      await db.kv.put({ key: "library", value: lib });
      await db.kv.delete("schedule");
      await db.kv.put({ key: "split", value: seed.split });
      await db.settings.put({ ...DEFAULTS, week: maxWeek, onboarded: true, key: "main" });
    });
    await markAllDirty();
    await get().init();
  },

  async createProgram(build) {
    const { mesos, library, settings } = get();
    const r = activateProgram({ mesoIds: mesos.map((m) => m.id), library, settings }, build, isoDate(new Date()));
    await db.mesos.put(r.meso);
    await db.kv.put({ key: "library", value: r.library });
    await db.kv.put({ key: "split", value: r.split });
    await db.settings.put({ ...r.settings, key: "main" });
    set({ mesos: [...mesos, r.meso], library: r.library, split: r.split, settings: r.settings, openSession: null });
  },

  setSettings(p) {
    const settings = { ...get().settings, ...p };
    if ("fx" in p) setFormulas(settings.fx);
    if ("muscleColors" in p) setMuscleColors(settings.muscleColors);
    set({ settings });
    void db.settings.put({ ...settings, key: "main" });
  },
  muscleOf(ex) { return get().library[ex]?.muscle ?? guessMuscle(ex); },
  weightsOf(ex) {
    const d = get().library[ex]; const m = d?.muscle ?? guessMuscle(ex);
    return [[m, 1], ...Object.entries(d?.contrib ?? {}).filter(([k, v]) => k !== m && v > 0) as [string, number][]];
  },
  extrasOf(ex, variant) {
    const d = withVariant(get().library[ex], variant); const out: Pick<ExLog, "bwf" | "base" | "bw"> = {};
    if (d?.bwf) { out.bwf = d.bwf; const bw = get().bodyweight; out.bw = bw.length ? [...bw].sort((a, b) => a.date.localeCompare(b.date))[bw.length - 1].kg : null; }
    if (d?.base) out.base = d.base;
    return out;
  },
  suggestAllContrib() {
    const lib = { ...get().library }; let n = 0;
    for (const d of Object.values(lib)) { if (d.contrib) continue; const c = suggestContrib(d.name, d.muscle); if (c) { lib[d.name] = { ...d, contrib: c }; n++; } }
    if (n) { set({ library: lib }); void db.kv.put({ key: "library", value: lib }); }
    return n;
  },

  addExtraSession(week, name, replaces) {
    const { settings, sessions } = get();
    const id = `${settings.activeMeso}w${week}-x${Date.now().toString(36)}`;
    const s: Session = { id, athleteId: settings.athleteId, meso: settings.activeMeso, week, name: name.trim().slice(0, 60) || "Extra session", date: isoDate(new Date()), status: "active", exercises: [], started: Date.now(), extra: true, ...(replaces ? { replaces } : {}) };
    set({ sessions: [...sessions, s], openSession: id });
    persistSession(s);
    void primeAlarm();
    return id;
  },
  addTimedSession(week, name, blocks, replaces) {
    const { settings, sessions } = get();
    const id = `${settings.activeMeso}w${week}-x${Date.now().toString(36)}`;
    const s: Session = { id, athleteId: settings.athleteId, meso: settings.activeMeso, week, name: name.trim().slice(0, 60) || "Timed session", date: isoDate(new Date()), status: "active", exercises: [], started: Date.now(), extra: true, ...(replaces ? { replaces } : {}), kind: "timed", blocks: blocks.map((b) => ({ ...b, result: undefined })) };
    set({ sessions: [...sessions, s], openSession: id });
    persistSession(s);
    return id;
  },
  setBlocks(sessionId, blocks) {
    const sessions = get().sessions.map((s) => (s.id === sessionId ? { ...s, blocks } : s));
    set({ sessions });
    const s = sessions.find((x) => x.id === sessionId); if (s) persistSession(s);
  },
  saveTemplates(list) { set({ templates: list }); void db.kv.put({ key: "templates", value: list }); },
  async duplicateProgram(mesoId) {
    const { mesos, split, muscleOf, settings } = get();
    const m = mesos.find((x) => x.id === mesoId);
    if (!m) return;
    const t = makeTemplate(m, copyName(m.name), m.id === settings.activeMeso ? split : (m.weeks[0]?.split ?? split), muscleOf, Date.now());
    await get().createProgram((id) => fromPlan(t.meso, id, t.split, t.name, t.muscles));
    get().say(`${t.name} is ready. Your logs stay with the original.`);
  },
  saveAsTemplate(mesoId, name) {
    const { mesos, split, muscleOf, templates, settings } = get();
    const m = mesos.find((x) => x.id === mesoId);
    if (!m) return;
    const t = makeTemplate(m, name, m.id === settings.activeMeso ? split : (m.weeks[0]?.split ?? split), muscleOf, Date.now());
    get().saveTemplates([...templates, t]);
    get().say(`Saved as a template: ${t.name}`);
  },
  async startFromTemplate(templateId, name) {
    const t = get().templates.find((x) => x.id === templateId);
    if (!t) return;
    await get().createProgram((id) => fromPlan(t.meso, id, t.split, name?.trim() || t.name, t.muscles));
  },
  saveRoutines(list) { set({ routines: list }); void db.kv.put({ key: "routines", value: list }); },
  saveSchedule(s) { set({ schedule: s }); void db.kv.put({ key: "schedule", value: s }); },
  startSession(week, name) {
    const { mesos, settings, sessions, library } = get();
    const id = `${settings.activeMeso}w${week}-${name}`;
    if (sessions.some((s) => s.id === id)) { set({ openSession: id }); return id; }
    const meso = mesos.find((m) => m.id === settings.activeMeso)!;
    const planned = meso.weeks.find((w) => w.week === week)?.sessions.find((s) => s.name === name);
    const effective = effectiveSessions(meso, week, get().adjustments, get().muscleOf).find((s) => s.name === name);
    const tms = settings.tms ?? {};
    const exercises: ExLog[] = (effective?.items ?? planned?.items ?? []).map((it) => {
      const def = library[it.exercise];
      const tm = it.lift ? tms[it.lift] : undefined;
      const wFor = (pct: number) => (tm ? Math.round((tm * pct) / 2.5) * 2.5 : null);
      // the plan can pin a variation; otherwise carry on with the one used last time
      const variant = it.variant && def?.variants?.some((v) => v.id === it.variant) ? it.variant : pickVariant(def, lastLog(it.exercise, sessions), settings.gym);
      // targets come from the last time this same variation was trained, else from any
      const lastV = (variant ? lastLog(it.exercise, sessions, undefined, variant) : null) ?? lastLog(it.exercise, sessions);
      const histV = variant ? exHistory(it.exercise, sessions, undefined, variant) : [];
      let sets: SetLog[];
      if (it.scheme) {
        sets = it.scheme.map((sc) => ({ weight: wFor(sc.pct), reps: null, myo: [], tr: sc.reps, amrap: !!sc.amrap }));
      } else {
        const tgt = suggestTarget(it, lastV, def, histV.length ? histV : exHistory(it.exercise, sessions));
        const w = it.pct != null && tm ? wFor(it.pct) : tgt.weight;
        const n = Math.max(1, tgt.sets ?? it.sets);
        sets = Array.from({ length: n }, (_, j) => ({ weight: tgt.perSet?.[j]?.weight ?? w, reps: null, myo: [], ...(tgt.amrapLast ? { tr: tgt.reps, amrap: j === n - 1 } : {}) }));
      }
      return { letter: it.letter, exercise: it.exercise, ...(it.filler ? { filler: true } : {}), ...(def?.uni || it.uni ? { uni: true } : {}), ...(variant ? { variant } : {}), unit: def?.unit ?? "kg", rir: it.rir, note: null, sets, ...get().extrasOf(it.exercise, variant) };
    });
    const s: Session = { id, athleteId: settings.athleteId, meso: settings.activeMeso, week, name, date: isoDate(new Date()), status: "active", exercises, started: Date.now() };
    set({ sessions: [...sessions, s], openSession: id });
    persistSession(s);
    void primeAlarm(); // a tap, so the browser may ask for notification permission now
    return id;
  },
  closeSession() { set({ openSession: null }); },

  updateEx(sessionId, idx, fn) {
    const sessions = get().sessions.map((s) => {
      if (s.id !== sessionId) return s;
      const next = { ...s, exercises: s.exercises.map((e, i) => (i === idx ? fn(e) : e)) };
      persistSession(next);
      return next;
    });
    set({ sessions });
  },
  moveGroup(sessionId, idx, dir) {
    const sessions = get().sessions.map((s) => {
      if (s.id !== sessionId) return s;
      const next = { ...s, exercises: moveGroup(s.exercises, idx, dir) };
      persistSession(next);
      return next;
    });
    set({ sessions });
  },
  removeFromSession(sessionId, idx) {
    const sessions = get().sessions.map((s) => {
      if (s.id !== sessionId) return s;
      const next = { ...s, exercises: s.exercises.filter((_, i) => i !== idx) };
      persistSession(next);
      return next;
    });
    set({ sessions });
  },
  linkExercise(sessionId, idx, link) {
    const sessions = get().sessions.map((s) => {
      if (s.id !== sessionId) return s;
      const next = { ...s, exercises: linkPrev(s.exercises, idx, link) };
      persistSession(next);
      return next;
    });
    set({ sessions });
  },
  joinExercise(sessionId, idx, join) {
    const sessions = get().sessions.map((s) => {
      if (s.id !== sessionId) return s;
      const next = { ...s, exercises: joinPrev(s.exercises, idx, join) };
      persistSession(next);
      return next;
    });
    set({ sessions });
  },
  /** Renames an exercise everywhere: library, every plan and every logged session. Renaming onto an existing name merges the two. */
  renameExercise(from, to) {
    const name = to.trim().slice(0, 80);
    if (!name || name === from) return false;
    const st = get();
    const library = { ...st.library };
    const def = library[from];
    if (!library[name] && def) library[name] = { ...def, name, guessed: false };
    delete library[from];
    const mesos = st.mesos.map((m) => ({ ...m, weeks: m.weeks.map((w) => ({ ...w, sessions: w.sessions.map((x) => ({ ...x, items: x.items.map((i) => (i.exercise === from ? { ...i, exercise: name } : i)) })) })) }));
    const sessions = st.sessions.map((x) => (x.exercises.some((e) => e.exercise === from) ? { ...x, exercises: x.exercises.map((e) => (e.exercise === from ? { ...e, exercise: name } : e)) } : x));
    const liftMap = st.settings.liftMap && Object.fromEntries(Object.entries(st.settings.liftMap).map(([k, v]) => [k, v === from ? name : v]));
    const settings = liftMap ? { ...st.settings, liftMap } : st.settings;
    set({ library, mesos, sessions, settings });
    void db.kv.put({ key: "library", value: library });
    void db.mesos.bulkPut(mesos.filter((m, i) => JSON.stringify(m) !== JSON.stringify(st.mesos[i])).map((m) => ({ ...m, athleteId: st.settings.athleteId })));
    void db.sessions.bulkPut(sessions.filter((x, i) => x !== st.sessions[i]));
    if (liftMap) void db.settings.put({ ...settings, key: "main" });
    return true;
  },
  setAvatar(url) {
    set({ avatar: url });
    if (url) void db.kv.put({ key: "avatar", value: url }); else void db.kv.delete("avatar");
  },
  setSessionNote(sessionId, note) {
    const sessions = get().sessions.map((x) => { if (x.id !== sessionId) return x; const n = { ...x, note: note || undefined }; persistSession(n); return n; });
    set({ sessions });
  },
  setSessionRest(sessionId, sec) {
    const sessions = get().sessions.map((x) => { if (x.id !== sessionId) return x; const n = { ...x, rest: sec }; persistSession(n); return n; });
    set({ sessions });
  },
  mergeVariations(base, parts) {
    const before = { library: get().library, mesos: get().mesos, sessions: get().sessions };
    const r = mergeVariants(before.library, before.mesos, before.sessions, base, parts);
    const changed = <T,>(a: T[], b: T[]) => b.filter((x, i) => x !== a[i]);
    const apply = async (to: typeof before, from: typeof before) => {
      set({ library: to.library, mesos: to.mesos, sessions: to.sessions });
      await db.kv.put({ key: "library", value: to.library });
      await db.mesos.bulkPut(changed(from.mesos, to.mesos) as unknown as Parameters<typeof db.mesos.bulkPut>[0]);
      await db.sessions.bulkPut(changed(from.sessions, to.sessions));
    };
    void apply(r, before);
    return { counts: r.counts, undo: () => apply(before, r) };
  },
  removeExercise(name) {
    const library = { ...get().library }; delete library[name];
    set({ library }); void db.kv.put({ key: "library", value: library });
  },
  addExercise(sessionId, name, link) {
    const { sessions, library } = get();
    const lg = lastLog(name, sessions);
    const w = lg ? working(lg.sets)[0]?.weight ?? null : null;
    const next = sessions.map((s) => {
      if (s.id !== sessionId) return s;
      const variant = pickVariant(library[name], lg, get().settings.gym);
      const ex: ExLog = { letter: "~", exercise: name, ...(library[name]?.uni ? { uni: true } : {}), ...(variant ? { variant } : {}), ...get().extrasOf(name, variant), unit: library[name]?.unit ?? "kg", rir: 2, note: null, sets: [{ weight: w, reps: null, myo: [] }, { weight: w, reps: null, myo: [] }] };
      const all = [...s.exercises, ex];
      const n = { ...s, exercises: link && s.exercises.length ? linkPrev(all, all.length - 1, true) : relabel(all) };
      persistSession(n);
      return n;
    });
    set({ sessions: next });
  },
  toggleSet(sessionId, exIdx, setIdx) {
    let started = false;
    const list = get().sessions.find((x) => x.id === sessionId)?.exercises ?? [];
    const r = runs(list)[exIdx];
    const from = exIdx - (r?.pos ?? 0);
    const members = list.slice(from, from + (r?.size ?? 1));
    // the set closes its round when no member after it has a set in the same round; a member with fewer sets drops out of later rounds
    const roundEnd = !members.some((m, k) => from + k > exIdx && !m.skipped && m.sets.length > setIdx);
    get().updateEx(sessionId, exIdx, (e) => ({
      ...e, sets: e.sets.map((s, i) => {
        if (i !== setIdx) return s;
        const done = !s.done; started = done;
        return { ...s, done };
      }),
    }));
    if (started && roundEnd) {
      const s = get().sessions.find((x) => x.id === sessionId);
      const inRound = members.filter((m) => !m.skipped && m.sets.length > setIdx);
      // a superset rests once per round, for as long as its longest member asks
      get().startRest(inRound.length && s ? Math.max(...inRound.map((m) => restFor(s, m, get().library, get().settings.restSec))) : undefined);
    }
  },

  finishSession(id, fb) {
    const { sessions, feedback, settings, adjustments } = get();
    const sess = sessions.find((s) => s.id === id)!;
    const hrNow = summarize(useHr.getState().samples);
    const cleaned: Session = { ...sess, status: "done", finished: Date.now(), ...(hrNow && useHr.getState().samples.length >= 10 ? { hr: hrNow } : {}),
      exercises: sess.exercises.map((e) => ({ ...e, sets: e.sets.map((s) => ({ ...s, done: s.done || (s.reps ?? 0) > 0 })) })).filter((e) => !e.skipped && e.sets.some(worked)) };
    const rows: Feedback[] = Object.entries(fb).map(([muscle, v]) => ({
      id: `${id}:${muscle}`, athleteId: settings.athleteId, sessionId: id, meso: sess.meso, week: sess.week, muscle,
      pump: v.pump, workload: v.workload, soreness: null, delta: null, state: "pending" as const,
    }));
    const keep = feedback.filter((f) => f.sessionId !== id);
    set({ sessions: sessions.map((s) => (s.id === id ? cleaned : s)), feedback: [...keep, ...rows], openSession: null });
    persistSession(cleaned);
    resetHr();
    void db.feedback.bulkPut(rows);
    void adjustments;
  },
  reopenSession(id) {
    const sessions = get().sessions.map((s) => (s.id === id ? { ...s, status: "active" as const } : s));
    set({ sessions, openSession: id });
    persistSession(sessions.find((s) => s.id === id)!);
    void primeAlarm();
  },
  deleteSession(id) {
    set({ sessions: get().sessions.filter((s) => s.id !== id), openSession: null });
    void db.sessions.delete(id);
  },

  /** Soreness is rated when the muscle is next trained. It completes the pump + soreness pair and yields a set suggestion. */
  setSoreness(fbId, soreness) {
    const { feedback, settings, sessions, targets, landmarks } = get();
    const f = feedback.find((x) => x.id === fbId);
    if (!f) return;
    let delta = feedbackDelta(f.pump, soreness, f.workload);
    delta = gateByStrength(delta, strengthTrend(sessions, f.muscle, sessions.find((x) => x.id === f.sessionId), get().muscleOf));
    const nextWeek = f.week + 1;
    const meso = get().mesos.find((m) => m.id === f.meso);
    if (!meso?.weeks.some((w) => w.week === nextWeek)) delta = 0;
    // do not exceed MRV for the next week
    const base = weekTarget(f.muscle, nextWeek, targets) ?? weekTarget(coarse(f.muscle), nextWeek, targets);
    const mrv = mrvFor(f.muscle, landmarks);
    if (delta > 0 && base != null && mrv != null && base + delta > mrv) delta = Math.max(0, mrv - base);
    const next: Feedback = { ...f, soreness, delta, state: settings.mode === "auto" ? "applied" : "pending" };
    set({ feedback: feedback.map((x) => (x.id === fbId ? next : x)) });
    void db.feedback.put(next);
    void sessions;
    if (settings.mode === "auto") get().resolveFeedback(fbId, true);
  },
  resolveFeedback(fbId, accept) {
    const { feedback, adjustments, settings } = get();
    const f = feedback.find((x) => x.id === fbId);
    if (!f) return;
    const next: Feedback = { ...f, state: accept ? "applied" : "skipped" };
    const fbs = feedback.map((x) => (x.id === fbId ? next : x));
    let adj = adjustments;
    if (accept && f.delta) {
      const a: Adjustment = { id: `adj:${fbId}`, athleteId: settings.athleteId, meso: f.meso, week: f.week + 1, muscle: f.muscle, delta: f.delta, source: "feedback" };
      adj = [...adjustments.filter((x) => x.id !== a.id), a];
      void db.adjustments.put(a);
    }
    set({ feedback: fbs, adjustments: adj });
    void db.feedback.put(next);
  },

  addBodyweight(kg, date = isoDate(new Date())) {
    // one typed weight per day: a second one for the same day replaces the first
    const same = get().bodyweight.find((b) => b.date === date && b.src !== "mealcost");
    const row: BodyWeight = { id: same?.id ?? uid(), athleteId: get().settings.athleteId, date, kg };
    set({ bodyweight: [...get().bodyweight.filter((b) => b.id !== row.id), row].sort((a, b) => a.date.localeCompare(b.date)) });
    void db.bodyweight.put(row);
  },
  saveBody(date, patch) {
    const { body, bodyweight, settings } = get();
    const prev = body.find((b) => b.date === date);
    const next = mergeBody(prev, settings.athleteId, date, patch);
    if (next) { set({ body: [...body.filter((b) => b.date !== date), next].sort((a, b) => a.date.localeCompare(b.date)) }); void db.body.put(next); }
    else if (prev) { set({ body: body.filter((b) => b.date !== date) }); void db.body.delete(prev.id); }
    if ("kg" in patch) {
      if (next?.kg != null) get().addBodyweight(next.kg, date);
      else { const mine = bodyweight.find((b) => b.date === date && b.src !== "mealcost"); if (mine) { set({ bodyweight: get().bodyweight.filter((b) => b.id !== mine.id) }); void db.bodyweight.delete(mine.id); } }
    }
  },
  savePain(p) {
    const id = p.id ?? uid();
    const row: Pain = { ...p, id, athleteId: get().settings.athleteId, area: p.area.trim().slice(0, 40), note: p.note.trim().slice(0, 1000), trigger: p.trigger?.trim().slice(0, 120) || undefined, level: Math.max(0, Math.min(10, Math.round(p.level))), updated: Date.now() };
    if (!row.resolved) delete row.resolved;
    set({ pains: [...get().pains.filter((x) => x.id !== id), row] });
    void db.pains.put(row);
    return id;
  },
  deletePain(id) { set({ pains: get().pains.filter((x) => x.id !== id) }); void db.pains.delete(id); },
  /** Weigh-ins from Mealcost. Entries you typed here win for the same day, and entries that left Mealcost are removed. */
  applyMealcost(list) {
    const { bodyweight, settings } = get();
    const manual = new Set(bodyweight.filter((b) => b.src !== "mealcost").map((b) => b.date));
    const want = new Map(list.filter((w) => !manual.has(w.date)).map((w) => [w.date, w.kg]));
    const have = new Map(bodyweight.filter((b) => b.src === "mealcost").map((b) => [b.date, b]));
    const puts: BodyWeight[] = [], drops: string[] = [];
    for (const [date, kg] of want) { const cur = have.get(date); if (!cur || cur.kg !== kg) puts.push({ id: `mc:${date}`, athleteId: settings.athleteId, date, kg, src: "mealcost" }); }
    for (const [date, b] of have) if (!want.has(date)) drops.push(b.id);
    if (!puts.length && !drops.length) return 0;
    const next = [...bodyweight.filter((b) => !drops.includes(b.id) && !puts.some((p) => p.id === b.id)), ...puts].sort((a, b) => a.date.localeCompare(b.date));
    set({ bodyweight: next });
    void db.bodyweight.bulkPut(puts); void db.bodyweight.bulkDelete(drops);
    return puts.length + drops.length;
  },
  editExercises(names, fn) {
    const before = get().library, library = { ...before };
    let count = 0;
    for (const n of names) if (library[n]) { library[n] = { ...fn(library[n]), name: n }; count++; }
    set({ library }); void db.kv.put({ key: "library", value: library });
    return { count, undo: () => { set({ library: before }); void db.kv.put({ key: "library", value: before }); } };
  },
  removeExercises(names) {
    const before = get().library, library = { ...before };
    let count = 0;
    for (const n of names) if (library[n]) { delete library[n]; count++; }
    set({ library }); void db.kv.put({ key: "library", value: library });
    return { count, undo: () => { set({ library: before }); void db.kv.put({ key: "library", value: before }); } };
  },
  setExercise(name, patch) {
    const library = { ...get().library, [name]: { ...get().library[name], name, ...patch, guessed: false } as ExerciseDef };
    set({ library });
    void db.kv.put({ key: "library", value: library });
  },

  startRest(sec) {
    const total = sec ?? get().settings.restSec;
    const until = Date.now() + total * 1000;
    set({ rest: { until, total } });
    setRestNotify(get().settings.restNotify !== false); setRestTone(get().settings.restTone);
    void primeAlarm().then(() => scheduleRest(until));
  },
  stopRest() { set({ rest: null }); void cancelRest(); },
  say(msg) { set({ toast: msg }); setTimeout(() => get().toast === msg && set({ toast: null }), 2600); },

  async exportAll() {
    const s = get();
    return JSON.stringify({ app: "ledger", version: 1, exported: new Date().toISOString(), settings: s.settings, mesos: s.mesos, sessions: s.sessions, feedback: s.feedback, adjustments: s.adjustments, bodyweight: s.bodyweight, body: s.body, pains: s.pains, library: s.library, split: s.split, schedule: s.schedule }, null, 1);
  },
  async importAll(json) {
    const d = JSON.parse(json);
    if (d.app !== "ledger") throw new Error("This file is not a Ledger backup.");
    await resetRemote();
    await db.delete(); await db.open();
    await db.settings.put({ ...d.settings, key: "main" });
    await db.mesos.bulkPut(d.mesos); await db.sessions.bulkPut(d.sessions); await db.feedback.bulkPut(d.feedback ?? []);
    await db.adjustments.bulkPut(d.adjustments ?? []); await db.bodyweight.bulkPut(d.bodyweight ?? []); await db.body.bulkPut(d.body ?? []); await db.pains.bulkPut(d.pains ?? []); await db.kv.put({ key: "library", value: d.library });
    if (Array.isArray(d.split)) await db.kv.put({ key: "split", value: d.split });
    if (d.schedule) await db.kv.put({ key: "schedule", value: cleanSchedule(d.schedule) });
    await get().init();
  },
  async resetAll() { await resetRemote(); await db.delete(); await db.open(); set({ sessions: [], mesos: [], feedback: [], adjustments: [], bodyweight: [], body: [], pains: [] }); await get().init(); },
}));

export type { SetLog, Unit };

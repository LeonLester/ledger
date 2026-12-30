export type Unit = "kg" | "lb" | "pin";
export type Mode = "sheet" | "feedback" | "auto";

export type LiftKey = "squat" | "bench" | "deadlift" | "ohp";
export interface SetScheme { pct: number; reps: number; amrap?: boolean }
export interface RirType { id: string; name: string; /** reps in reserve in the first week of a block */ start: number; /** reps in reserve in the last build week */ end: number }
export interface PlanItem {
  letter: string; exercise: string; sets: number; repLo: number | null; repHi: number | null; rir: number | null;
  /** which RIR type this exercise follows on this day; its RIR then moves from the type's first week to its last */
  rirType?: string;
  /** sets in the last build week; sets then ramp from `sets` in week 1 to this */
  setsEnd?: number;
  /** a filler in this program: can be done early whenever the planned equipment is taken, for example calves on an upper body day */
  filler?: boolean;
  /** powerlifting: lift whose training max the percentages refer to */
  lift?: LiftKey; pct?: number; scheme?: SetScheme[]; desc?: string;
  /** whole seconds to pause at the bottom of each rep, 1 to 30; absent when none */
  pause?: number;
  /** timed steps for this exercise in this plan, for example a PNF stretch; the lifter starts it from the exercise */
  timer?: ExTimer;
  /** mobility has no load and no effort rating; it is prescribed as a hold, timed steps or reps with a pause */
  kind?: "strength" | "mobility"; mob?: "hold" | "steps" | "reps"; /** seconds of one hold, when mob is hold */ hold?: number; /** one side at a time: each set logs a left and a right result */ uni?: boolean;
  /** a coach's note for this exercise, shown to the lifter on it */ note?: string;
  /** a coach's form or demo video for this exercise, shown to the lifter on the exercise */
  link?: string;
  /** the variation of this exercise the session starts on (id in the exercise's variants), for example low bar; empty means the last one used */
  variant?: string;
}
export interface PlanSession { name: string; items: PlanItem[]; /** a follow-along video for the whole session, set by the coach */ video?: string; /** a coach's note for the whole session, shown at the top of it */ note?: string }
export interface PlanWeek { week: number; sessions: PlanSession[]; /** set when the weekday layout differs from week to week */ split?: { day: string; session: string; emphasis: string }[] }
export interface Meso {
  id: string; name: string; weeks: PlanWeek[]; deload?: boolean; /** no fixed weekdays: sessions run in order, whenever the lifter can train */ flexible?: boolean; /** weekly hard-set targets per muscle, one value per week (null = none) */ volTargets?: Record<string, (number | null)[]>;
  /** a week of this program is this many days and does not follow the calendar week: its layout rows are Day 1, Day 2 ... and the next week starts the day after the last one */ cycle?: number;
  /** the date week 1 starts, which places the plan on the calendar */ start?: string;
}

export interface SetLog { weight: number | null; reps: number | null; /** reps of each mini-set after the first (myo-reps or rest-pause) */ myo: number[]; /** this set is a myo-rep set even before any mini-set is logged */ myoOn?: boolean; rir?: number | null; /** a warm-up set: it is kept in the log but never counts as volume, a record, an estimate or a basis for progression */ warm?: boolean; done?: boolean; tr?: number | null; amrap?: boolean;
  /** one-sided exercise: reps of the left and right side. `reps` then holds the weaker side, so records and volume stay safe */ sides?: { l: number | null; r: number | null }; /** which side was done first */ first?: "L" | "R";
  /** one-sided myo-reps: the mini-sets of each side. `reps` and `myo` then hold the side with the lower total, so records and volume stay safe */ sidesMyo?: { l: number[]; r: number[] } }
export interface RepMetric { rom: number; mcv: number; pv: number; dev: number; tUp: number }
export interface BarPathRec { set: number; at: number; fps: number; pts: [number, number][]; reps: RepMetric[] }
export interface ExLog { letter: string; exercise: string; /** planned as a filler */ filler?: boolean; unit: Unit | null; rir: number | null; sets: SetLog[]; note: string | null; /** share of bodyweight added to the logged load (1 for a pull-up) */ bwf?: number; /** kg already on the implement before any plates (sled, machine carriage) */ base?: number; /** bodyweight in kg when the exercise was added */ bw?: number | null; tech?: number | null; form?: string[]; paths?: BarPathRec[]; /** seconds of rest after each set, for this session only */ rest?: number;
  /** which machine variant of the exercise was used (id in the exercise's variants) */ variant?: string;
  /** one side at a time (single-arm row, split squat): each set logs a left and a right rep count */ uni?: boolean; /** left out of today's session; it stays visible so the skip can be undone and is dropped when the session is saved */ skipped?: boolean;
  /** machine settings used in this session, for example seat height 4 */ setup?: SetupItem[];
  /** timed steps for this exercise in this session only; the library default is used when missing */ timer?: ExTimer; /** what the last timer run did */ timerResult?: { sec: number; rounds: number; at: number } }
/**
 * A timed block: work and rest repeated. 10 s contract and 5 s relax for 5 rounds is a PNF stretch, 30 s hard and 30 s easy for 10 rounds
 * is intervals, one 1800 s round with no rest is steady cardio. Seconds everywhere.
 */
/** One step of a round in a custom timed block, for example "Push against the stretch" for 10 s. */
export interface TimedStep { label: string; sec: number; /** a pause rather than an effort: shown in the calm colour and counted as rest */ rest?: boolean; /** what to do, shown under the step name while it runs */ cue?: string }
/** A timer attached to one exercise: rounds of steps, such as a PNF stretch. Works inside any normal session. */
export interface ExTimer { prep: number; rounds: number; steps: TimedStep[] }
export interface TimedBlock {
  id: string; name: string;
  /** seconds to get ready before the first round */ prep: number;
  work: number; rest: number; rounds: number;
  /** what to call each part on the clock, for example Contract and Relax */ workLabel?: string; restLabel?: string;
  note?: string;
  /** your own steps for each round, in order. When present they replace work and rest: PNF is push against 10 s, push into the stretch 10 s, relax 10 s */
  steps?: TimedStep[];
  /** the kind of cardio: treadmill, bike, rower and so on. It decides which numbers are offered */ mode?: string;
  /** what happened when it was run. Everything after `at` is typed in by the lifter. */
  result?: { sec: number; rounds: number; at: number; km?: number; bpm?: number; maxBpm?: number; rpe?: number; speed?: number; incline?: number; watts?: number; rpm?: number; kcal?: number; level?: number };
}
/** a saved list of blocks that can be started again */
export interface Routine { id: string; name: string; blocks: TimedBlock[] }
export interface Session {
  id: string; athleteId: string; meso: string; week: number; name: string;
  date: string | null; status: "done" | "active"; exercises: ExLog[]; started?: number; finished?: number; /** an out-of-program session, added by the lifter (travel, a different gym) */ extra?: boolean; /** name of the planned session this one stands in for */ replaces?: string; /** note for the whole session */ note?: string; /** seconds of rest after each set, for this whole session */ rest?: number;
  /** a timed session (cardio, mobility, intervals) has blocks on a clock instead of exercises with sets */ kind?: "timed"; blocks?: TimedBlock[];
  /** heart rate over the session from a Bluetooth sensor: average and peak bpm */ hr?: { avg: number; max: number };
}
export interface Feedback {
  id: string; athleteId: string; sessionId: string; meso: string; week: number; muscle: string;
  pump: number; workload: number; soreness: number | null; delta: number | null;
  state: "pending" | "applied" | "skipped";
}
export interface Adjustment { id: string; athleteId: string; meso: string; week: number; muscle: string; delta: number; source: "feedback" | "manual" }
/** One day of body numbers: weight, morning heart rate, sleep and tape measurements. The id is the date, so a day has one row. */
export interface BodyLog {
  id: string; athleteId: string; date: string; updated: number; note?: string;
  kg?: number; restHr?: number; hrv?: number; sleepH?: number; bf?: number; steps?: number;
  neck?: number; shoulders?: number; chest?: number; waist?: number; hips?: number; armL?: number; armR?: number; forearmL?: number; forearmR?: number; thighL?: number; thighR?: number; calfL?: number; calfR?: number;
}
/** A pain, tightness or injury the lifter wants the coach to see. */
export interface Pain {
  id: string; athleteId: string; date: string; updated: number;
  area: string; /** 0 none to 10 worst */ level: number; kind: "pain" | "tight" | "injury" | "other";
  note: string; /** what brings it on, the exercise or movement */ trigger?: string;
  /** the date it went away */ resolved?: string;
}
export interface BodyWeight { id: string; athleteId: string; date: string; kg: number; src?: "mealcost" }
/** lever geometry of a plate-loaded or pin machine, any length unit as long as both arms use it */
export interface LeverSpec {
  /** pivot to plates */ loadArm: number; /** pivot to handle or pad */ userArm: number;
  /** handle arm angle above level at the bottom and top of the rep, degrees */ start: number; end: number;
  /** angle of the plate arm relative to the handle arm, 0 same side or 180 opposite */ offset: number;
  /** empty arm mass in kg and the distance from the pivot to its centre */ armMass: number; armCom: number;
  path: "arc" | "fixed"; /** fixed pull direction in degrees from level */ pull: number;
}
/** how far the load rises and how far the limb travels, any length unit: true resistance is the logged load times rise over travel */
/** a joint through the stroke, read at ten even steps of the force point's travel: its angle in degrees and the distance from the joint to the line of the resistance in cm */
export interface JointCurve { id: string; ang: number[]; arm: number[] }
export interface MechSpec {
  dxVer: number; dx: number; /** the two numbers are distances travelled or lever arm lengths; the ratio is the same */ kind?: "dist" | "arm";
  /** from video: kg felt per kg of plates in each tenth of the stroke */ prof?: number[];
  /** from video: joint angles and resistance lever arms in each tenth of the stroke */ joints?: JointCurve[];
  /** when it was measured */ at?: number;
}
/** one adjustment on a machine, for example seat height 4 */
export interface SetupItem { k: string; v: string }
/**
 * One way to do an exercise: a machine, a brand, a gym. Calf raise on a Smith machine, on a leg press, or on the Smith with more friction in the main gym.
 * Logs of every variant stay under the one exercise. `load` replaces the exercise's own bodyweight share, machine weight and mechanical advantage,
 * for example when the Smith needs bodyweight counted and the leg press does not. Without it the exercise's own numbers apply.
 */
export interface MachineVariant {
  id: string;
  /** Smith machine, Leg press, Hack squat, Cable */ machine: string; brand?: string;
  /** the gym it is in */ gym?: string;
  /** tells two of the same machine apart, for example "left one, more friction" */ label?: string;
  note?: string;
  load?: { bwf?: number; base?: number; ma?: MechSpec };
  /** what to set up on it each time: seat height, back pad, pin position */ setup?: SetupItem[];
}
export type ProgKind = "double" | "dynamic" | "triple" | "linear" | "step" | "amrap" | "pct";
/** how the next session's load is chosen for one exercise */
export interface ProgSpec { kind: ProgKind; /** step: sessions to stay on a load */ hold?: number; /** step: kg added per step */ step?: number; /** triple: most sets before the load goes up */ maxSets?: number; /** amrap: percent added to the next load for every rep above the planned reps on the last set */ pctPerRep?: number; /** pct: percent of the reference 1RM, and that 1RM in kg (blank = best estimate from the log) */ pct?: number; ref?: number }
export interface ExerciseDef {
  /** timed steps run from the exercise, for example a PNF stretch */ timer?: ExTimer;
  name: string; /** primary muscle: the one that limits the set */ muscle: string; unit: Unit; increment: number; guessed?: boolean;
  /** secondary muscles and the share of a set each one earns (0 to 1) */ contrib?: Record<string, number>;
  /** share of bodyweight that counts as load (pull-up 1, dip 0.9) */ bwf?: number;
  /** kg on the implement with no plates, for example a leg press sled */ base?: number;
  /** note shown every time this exercise is logged */ note?: string;
  /** seconds of rest after each set of this exercise, every session */ rest?: number;
  /** RIR type a new plan row starts with */ rirType?: string;
  /** load progression scheme, double progression when missing */ prog?: ProgSpec;
  /** vertical rise of the load over limb travel, gives the true resistance */ ma?: MechSpec;
  /** lever geometry, used to show the effective load at the bottom and top */ lever?: LeverSpec;
  /** the machines this exercise can be done on, each with its own load maths and notes */ variants?: MachineVariant[];
  /** machine settings for the exercise when no variant is chosen: seat height, back pad */ setup?: SetupItem[];
  /** done one side at a time: sessions log left and right reps for each set */ uni?: boolean;
  /** a video of how to do it, usually YouTube; opened from the exercise while logging */
  link?: string;
}

export interface Settings {
  athleteId: string; mode: Mode; unit: Unit; bar: number; plates: number[]; restSec: number;
  restNotify?: boolean; /** the sound when the rest is over */ restTone?: "ringtone" | "notification" | "alarm"; /** show the running session in the notification bar */ liveNotify?: boolean; /** the gym you train in now: its machines are offered first */ gym?: string; theme: "auto" | "dark" | "light"; /** Learn and Library in the bottom bar: off unless listed. They are always reachable from More */ navTabs?: ("learn" | "library")[]; /** text size across the app */ textSize?: "s" | "m" | "l" | "xl"; /** a Bluetooth heart rate sensor (the watch) used during sessions, remembered so it reconnects */ hrDevice?: string; rirTypes?: RirType[]; /** how many hard sets a myo-rep set counts as */ myoSet?: number; /** extra sets each mini-set adds to that */ myoMini?: number; /** seconds of rest between mini-sets */ myoRest?: number; mesoStart: string | null; activeMeso: string; week: number;
  fx?: import("./lib/formulas").Formulas; onboarded?: boolean; /** the Learn guide: read, or put off for later */ learn?: "read" | "later"; effort?: "rir" | "rpe"; /** your own colour for a muscle group, by primary muscle name, as #rrggbb */ muscleColors?: Record<string, string>; sex?: "m" | "f"; tms?: Partial<Record<LiftKey, number>>; liftMap?: Partial<Record<LiftKey, string>>;
}
export interface Seed {
  mesos: Meso[]; sessions: Omit<Session, "athleteId" | "status">[]; library: Record<string, string>;
  targets: Record<string, (number | null)[]>; landmarks: Record<string, { mv: number | null; mev: number | null; mav: number | null; mrv: number | null }>;
  split: { day: string; session: string; emphasis: string }[]; mobility: { session: string; letter: string; exercise: string; sets: number | null; reps: string; tempo: string | null; note: string | null }[];
}

/** A form review video a coach saved for one client and exercise. A client can have many per exercise. */
export interface FormLink { id: string; exercise: string; url: string; title: string | null; note: string | null; created: number }

/** A program saved to start new ones from: the plan without dates, logs or the block it came from. */
export interface SavedTemplate { id: string; name: string; meso: Omit<Meso, "id" | "start">; split: Seed["split"]; /** muscle of each exercise, so a new account or library still places them */ muscles: Record<string, string>; saved: number }

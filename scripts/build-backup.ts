// Builds a Ledger backup (More, Data, Restore backup) from the history files made by mesos-to-ledger.py and date-history.py.
// Usage: esbuild scripts/build-backup.ts --bundle --platform=node --format=esm --outfile=.build-backup.mjs && node .build-backup.mjs imports/history imports/radka-ledger-backup.json
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { CAT } from "../src/data/catalog";
import { defaultIncrement } from "../src/lib/math";
import { guessMuscle } from "../src/lib/muscles";
import type { ExerciseDef, ExLog, Meso, Session, Settings } from "../src/types";

const [dir, out] = process.argv.slice(2);
const ATHLETE = "me";
const mesos: Meso[] = [];
const sessions: Session[] = [];
const library: Record<string, ExerciseDef> = {};

const addLib = (m: Meso, muscles: Record<string, string> = {}) => {
  for (const w of m.weeks) for (const s of w.sessions) for (const it of s.items) {
    if (library[it.exercise]) continue;
    const base = CAT[it.exercise.replace(/ \(T2\)$/, "")];
    library[it.exercise] = { name: it.exercise, muscle: muscles[it.exercise] ?? base?.muscle ?? guessMuscle(it.exercise), unit: "kg", increment: base?.inc ?? defaultIncrement("kg") };
  }
};

type FileSet = { weight: number | null; reps: number | null; rir?: number; warm?: boolean };
type FileLog = { meso: string; sessions: { id: string; week: number; name: string; date?: string; exercises: { letter: string; exercise: string; sets: FileSet[] }[] }[] };

function addBlock(id: string, program: { meso: Omit<Meso, "id"> & { name: string } }, log: FileLog, muscles?: Record<string, string>, dates?: (s: FileLog["sessions"][number]) => string | null) {
  const meso = { ...program.meso, id, athleteId: ATHLETE } as Meso;
  mesos.push(meso);
  addLib(meso, muscles);
  for (const s of log.sessions) {
    const exercises: ExLog[] = s.exercises.map((e) => ({
      letter: e.letter, exercise: e.exercise, unit: "kg", rir: null, note: null,
      sets: e.sets.map((x) => ({ weight: x.weight, reps: x.reps, myo: [], done: true, ...(x.rir !== undefined ? { rir: x.rir } : {}), ...(x.warm ? { warm: true } : {}) })),
    }));
    const date = dates ? dates(s) : (s.date ?? null);
    sessions.push({ id: s.id, athleteId: ATHLETE, meso: id, week: s.week, name: s.name, date, status: "done", exercises, finished: date ? new Date(date + "T12:00:00").getTime() : Date.now() });
  }
}

const read = (p: string) => JSON.parse(readFileSync(p, "utf8"));
const nums = readdirSync(dir).filter((f) => /^\d\d-program\.json$/.test(f)).map((f) => f.slice(0, 2)).sort();
nums.forEach((n, i) => addBlock(`m${i + 1}`, read(`${dir}/${n}-program.json`), read(`${dir}/${n}-log.dated.json`)));

// the current block, from the Meso sheet: the Monday session is on Dec 7, the week starts the day before
const cur = read("imports/radka-strength-hypertrophy-program.json");
const curDay: Record<string, string> = { Monday: "2026-12-07", Tuesday: "2026-12-08", Thursday: "2026-12-10", Friday: "2026-12-11", Saturday: "2026-12-12" };
const curId = `m${nums.length + 1}`;
addBlock(curId, { meso: { ...cur.meso, start: "2026-12-07" } }, read("imports/radka-strength-hypertrophy-log.json"), cur.library, (s) => curDay[s.name] ?? null);

const settings: Settings = {
  athleteId: ATHLETE, mode: "feedback", unit: "kg", bar: 20, plates: [25, 20, 15, 10, 5, 2.5, 1.25], restSec: 150,
  theme: "auto", mesoStart: null, activeMeso: curId, week: 2, effort: "rir", onboarded: true,
} as Settings;

writeFileSync(out, JSON.stringify({ app: "ledger", version: 1, exported: new Date().toISOString(), settings, mesos, sessions, feedback: [], adjustments: [], bodyweight: [], body: [], pains: [], library }, null, 1));
console.log(`${mesos.length} blocks, ${sessions.length} sessions, ${sessions.reduce((a, s) => a + s.exercises.reduce((b, e) => b + e.sets.length, 0), 0)} sets, ${Object.keys(library).length} exercises -> ${out}`);

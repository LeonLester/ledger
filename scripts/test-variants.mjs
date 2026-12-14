import { suggestMerges, mergeVariants } from "../src/lib/variants";
import { lastLog, exHistory } from "../src/lib/selectors";
import { sessionPrs } from "../src/lib/pr";
let fail = 0;
const ok = (c, m) => { if (c) console.log("ok", m); else { fail++; console.log("FAIL", m); } };
const lib = {
  "High bar squat": { name: "High bar squat", muscle: "Quads", unit: "kg", increment: 2.5 },
  "Low bar squat": { name: "Low bar squat", muscle: "Quads", unit: "kg", increment: 2.5 },
  "Hack squat": { name: "Hack squat", muscle: "Quads", unit: "kg", increment: 5, base: 20 },
  "Bench press": { name: "Bench press", muscle: "Chest", unit: "kg", increment: 2.5 },
  "Hammer curl": { name: "Hammer curl", muscle: "Biceps", unit: "kg", increment: 1 },
  "Leg curl": { name: "Leg curl", muscle: "Hamstrings", unit: "kg", increment: 5 },
};
const sug = suggestMerges(lib);
ok(sug.length === 1 && sug[0].base === "Squat" && sug[0].parts.length === 3, "suggests squat group only");
ok(sug[0].parts.find((p) => p.from === "Low bar squat").name === "Low bar", "variation name from the front words");
const set = (w, r) => ({ weight: w, reps: r, myo: [], done: true });
const ex = (exercise, sets) => ({ letter: "A", exercise, unit: "kg", rir: 2, note: null, sets });
const sess = (id, week, exercises) => ({ id, athleteId: "a", meso: "m1", week, name: "Legs 1", date: `2025-01-0${week}`, status: "done", exercises });
const sessions = [sess("s1", 1, [ex("High bar squat", [set(100, 5)])]), sess("s2", 2, [ex("Low bar squat", [set(120, 5)])])];
const mesos = [{ id: "m1", name: "x", weeks: [{ week: 1, sessions: [{ name: "Legs 1", items: [{ letter: "A", exercise: "Low bar squat", sets: 3, reps: 5 }] }] }] }];
const r = mergeVariants(lib, mesos, sessions, "Squat", sug[0].parts);
ok(!r.library["High bar squat"] && !r.library["Low bar squat"] && r.library["Squat"].variants.length === 3, "old entries replaced by one with 3 variations");
ok(r.counts.logs === 2 && r.counts.sets === 2 && r.counts.plans === 1, "counts logs, sets, plans");
ok(r.sessions.every((s) => s.exercises[0].exercise === "Squat" && s.exercises[0].variant), "sessions retagged");
ok(r.mesos[0].weeks[0].sessions[0].items[0].variant === r.sessions[1].exercises[0].variant, "plan row pinned to the same variation id");
ok(sessions[0].exercises[0].exercise === "High bar squat", "input not mutated");
const hack = r.library["Squat"].variants.find((v) => v.machine === "Hack");
ok(hack.load?.base === 20, "differing load maths kept on that variation");
const lowId = r.sessions[1].exercises[0].variant, highId = r.sessions[0].exercises[0].variant;
ok(lastLog("Squat", r.sessions, undefined, highId).sets[0].weight === 100, "last log filters by variation");
ok(lastLog("Squat", r.sessions).sets[0].weight === 120, "last log without variation sees all");
ok(exHistory("Squat", r.sessions, undefined, lowId).length === 1, "history filters by variation");
const cur = sess("s3", 3, [{ ...ex("Squat", [set(110, 5)]), variant: highId }]);
const prs = sessionPrs(cur, [...r.sessions, cur], [], { mesoStart: null, split: [] });
ok(prs.length > 0, "110 x 5 is a high bar record against 100 x 5");
const cur2 = sess("s4", 4, [{ ...ex("Squat", [set(110, 5)]), variant: lowId }]);
const prs2 = sessionPrs(cur2, [...r.sessions, cur2], [], { mesoStart: null, split: [] });
ok(prs2.length === 0, "110 x 5 is no low bar record against 120 x 5");
process.exit(fail ? 1 : 0);

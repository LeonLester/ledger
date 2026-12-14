import { parseProgramFile, parseLogFile } from "../src/lib/programFile.ts";
import { readFileSync } from "node:fs";
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
const throws = (text, re, m) => { try { parseProgramFile(text); ok(false, m + " (no error)"); } catch (e) { ok(re.test(e.message), `${m}: ${e.message}`); } };

const good = { name: "Block", weeks: [{ week: 1, sessions: [{ name: "A", items: [{ letter: "A1", exercise: "RDL", sets: 2, repLo: 5, repHi: 12, rir: null, desc: "Rest 2 min" }] }] }], flexible: true };
const g = parseProgramFile(JSON.stringify(good));
ok(g.meso.name === "Block" && g.meso.weeks.length === 1 && g.meso.flexible === true, "a bare mesocycle parses");
ok(g.meso.weeks[0].sessions[0].items[0].desc === "Rest 2 min" && g.meso.weeks[0].sessions[0].items[0].rir === null, "items keep desc and null RIR");
ok(Object.keys(g.muscles).length === 0, "no library means no muscles");

const withPause = (p) => JSON.stringify({ ...good, weeks: [{ week: 1, sessions: [{ name: "A", items: [{ letter: "A1", exercise: "Squat", sets: 3, repLo: 6, repHi: 8, rir: 2, pause: p }] }] }] });
ok(parseProgramFile(withPause(2)).meso.weeks[0].sessions[0].items[0].pause === 2, "pause 2 is kept");
ok(!("pause" in g.meso.weeks[0].sessions[0].items[0]), "no pause when absent");
for (const p of [0, 31, 2.5, "2", null]) throws(withPause(p), /Week 1, session 1, exercise 1: pause/, `rejects pause ${JSON.stringify(p)}`);

const wrapped = parseProgramFile(JSON.stringify({ meso: good, mode: "feedback", library: { RDL: "Hamstrings", " ": "x", Bad: 3 } }));
ok(wrapped.meso.name === "Block" && wrapped.muscles.RDL === "Hamstrings" && !("Bad" in wrapped.muscles) && !(" " in wrapped.muscles), "payload wrapper: keeps meso, keeps only string muscles");
ok(!("id" in wrapped.meso), "the id is not taken from the file");

throws("not json", /not JSON/, "rejects non-JSON");
throws(JSON.stringify({ weeks: [] }), /needs a name|name is missing/, "rejects a program with no name");
throws(JSON.stringify({ name: "x", weeks: [] }), /no weeks/, "rejects a program with no weeks");
throws(JSON.stringify({ name: "x", weeks: [{ week: 2, sessions: [] }] }), /Week 1.*no sessions/, "names the week that has no sessions");
throws(JSON.stringify({ name: "x", weeks: [{ week: 1, sessions: [{ name: "A", items: [{ letter: "A1", exercise: "RDL", sets: 0 }] }] }] }), /Week 1, session 1, exercise 1: sets/, "names the exercise with bad sets");
throws(JSON.stringify({ name: "x", weeks: [{ week: 1, sessions: [{ name: "A", items: [{ letter: "A1", exercise: " ", sets: 2 }] }] }] }), /exercise name is missing/, "rejects a blank exercise name");

const thanos = readFileSync(process.env.THANOS_FILE ?? "/dev/null", "utf8").trim();
if (thanos) {
  const t = parseProgramFile(thanos);
  ok(t.meso.weeks.length === 6, "Thanos file: 6 weeks");
  ok(t.meso.weeks.every((w) => w.sessions.map((s) => s.name).join() === "A,B,C"), "Thanos file: sessions A, B, C every week");
  ok(t.meso.weeks.every((w) => w.sessions.reduce((n, s) => n + s.items.length, 0) === 25), "Thanos file: 25 exercises a week");
  ok(t.meso.weeks.flatMap((w) => w.sessions.flatMap((s) => s.items)).every((i) => t.muscles[i.exercise]), "Thanos file: every exercise has a muscle");
}

const logOk = parseLogFile(JSON.stringify({ meso: "Block", sessions: [{ id: "x1", week: 1, name: "A", exercises: [{ letter: "A1", exercise: "RDL", sets: [{ weight: 40, reps: null }, { weight: null, reps: 8 }] }] }] }));
ok(logOk.meso === "Block" && logOk.sessions[0].exercises[0].sets[0].reps === null && logOk.sessions[0].exercises[0].sets[1].weight === null, "log file keeps blank weights and reps as null");
const logErr = (text, re, m) => { try { parseLogFile(text); ok(false, m + " (no error)"); } catch (e) { ok(re.test(e.message), `${m}: ${e.message}`); } };
logErr(JSON.stringify({ meso: "B", sessions: [{ id: "x", week: 0, name: "A", exercises: [{ letter: "A1", exercise: "RDL", sets: [] }] }] }), /Session 1: has no week number/, "log file rejects a week below 1");
logErr(JSON.stringify({ meso: "B", sessions: [{ id: "x", week: 1, name: "A", exercises: [{ letter: "A1", exercise: "RDL", sets: [{ weight: -5, reps: 3 }] }] }] }), /weight is out of range/, "log file rejects a negative weight");
const logWith = (date) => JSON.stringify({ meso: "B", sessions: [{ id: "x", week: 1, name: "A", ...(date === undefined ? {} : { date }), exercises: [{ letter: "A1", exercise: "RDL", sets: [{ weight: 40, reps: 8 }] }] }] });
ok(parseLogFile(logWith("2025-03-04")).sessions[0].date === "2025-03-04", "log file keeps a date");
ok(!("date" in parseLogFile(logWith(undefined)).sessions[0]) && !("date" in parseLogFile(logWith(null)).sessions[0]), "log file without a date has none");
logErr(logWith("4 March"), /Session 1: date must be written YYYY-MM-DD/, "log file rejects a date that is not YYYY-MM-DD");
logErr(logWith("2025-13-45"), /date must be written/, "log file rejects an impossible date");
const many = (n) => JSON.stringify({ meso: "B", sessions: Array.from({ length: n }, (_, i) => ({ id: `s${i}`, week: 1 + (i % 30), name: "A", exercises: [{ letter: "A1", exercise: "RDL", sets: [{ weight: 40, reps: 8 }] }] })) });
ok(parseLogFile(many(300)).sessions.length === 300, "log file takes a whole block of sessions (300)");
logErr(many(1001), /at most 1000 sessions/, "log file rejects more than 1000 sessions");
const withSet = (x) => JSON.stringify({ meso: "B", sessions: [{ id: "s1", week: 1, name: "A", exercises: [{ letter: "A1", exercise: "RDL", sets: [x] }] }] });
const kept = parseLogFile(withSet({ weight: 40, reps: 8, warm: true, rir: 3 })).sessions[0].exercises[0].sets[0];
ok(kept.warm === true && kept.rir === 3 && kept.weight === 40, "log file keeps warm and rir");
ok(parseLogFile(withSet({ weight: 40, reps: 8, rir: 0 })).sessions[0].exercises[0].sets[0].rir === 0, "log file keeps rir 0");
const plain = parseLogFile(withSet({ weight: 40, reps: 8, warm: false, rir: null })).sessions[0].exercises[0].sets[0];
ok(!("warm" in plain) && !("rir" in plain), "a working set without effort carries neither field");
logErr(withSet({ weight: 40, reps: 8, warm: "yes" }), /Session 1, exercise 1, set 1: warm must be true or false/, "log file rejects a non-boolean warm");
logErr(withSet({ weight: 40, reps: 8, rir: 2.5 }), /Session 1, exercise 1, set 1: rir must be a whole number from 0 to 10/, "log file rejects a fractional rir");
logErr(withSet({ weight: 40, reps: 8, rir: 11 }), /rir must be a whole number from 0 to 10/, "log file rejects rir above 10");
logErr(withSet({ weight: 40, reps: 8, rir: -1 }), /rir must be a whole number/, "log file rejects a negative rir");
logErr(withSet({ weight: 40, reps: 8, rir: "2" }), /rir must be a whole number/, "log file rejects a text rir");
const logFile = process.env.LOG_FILE ?? "";
if (logFile) { const l = parseLogFile(readFileSync(logFile, "utf8")); ok(l.sessions.length === 8 && l.sessions.every((x) => x.exercises.every((e) => e.sets.every((y) => y.reps === null))), "Log 4 loads file: 8 sessions, reps blank"); }
console.log(fails ? `${fails} failed` : "program file tests ok");
process.exit(fails ? 1 : 0);

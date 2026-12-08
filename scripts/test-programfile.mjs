import { parseProgramFile } from "../src/lib/programFile.ts";
import { readFileSync } from "node:fs";
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
const throws = (text, re, m) => { try { parseProgramFile(text); ok(false, m + " (no error)"); } catch (e) { ok(re.test(e.message), `${m}: ${e.message}`); } };

const good = { name: "Block", weeks: [{ week: 1, sessions: [{ name: "A", items: [{ letter: "A1", exercise: "RDL", sets: 2, repLo: 5, repHi: 12, rir: null, desc: "Rest 2 min" }] }] }], flexible: true };
const g = parseProgramFile(JSON.stringify(good));
ok(g.meso.name === "Block" && g.meso.weeks.length === 1 && g.meso.flexible === true, "a bare mesocycle parses");
ok(g.meso.weeks[0].sessions[0].items[0].desc === "Rest 2 min" && g.meso.weeks[0].sessions[0].items[0].rir === null, "items keep desc and null RIR");
ok(Object.keys(g.muscles).length === 0, "no library means no muscles");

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
console.log(fails ? `${fails} failed` : "program file tests ok");
process.exit(fails ? 1 : 0);

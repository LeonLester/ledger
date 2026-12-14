// Run with: node scripts/test-core.mjs  (Node 22 strips types)
import { Tracker, analyze, toGray } from "../src/lib/barpath.ts";
import { buildSplit, TEMPLATES } from "../src/data/templates.ts";
import { PROGRAMS, trainingMaxes } from "../src/data/programs.ts";
import { sessionPrs } from "../src/lib/pr.ts";
import { parseSets } from "../src/lib/sheet.ts";
import { linkPrev, joinPrev, relabel, runs, roundOrder, muscleColor } from "../src/lib/groups.ts";
import { sampleYear } from "../src/data/sampleYear.ts";
import { tr as gr, loadGreek } from "../src/i18n/index.ts";
import { rirForType, DEFAULT_RIR_TYPES } from "../src/lib/rir.ts";
import { kgLoad, bestE1rm } from "../src/lib/math.ts";
import { setsPerMuscle } from "../src/lib/selectors.ts";
import { suggestContrib } from "../src/lib/muscles.ts";
import { isMyo, setCredit } from "../src/lib/math.ts";
import { repsLabel, repsText, setsLine, setsSummary } from "../src/lib/selectors.ts";
import { setMuscleColors } from "../src/lib/groups.ts";
import { sidesReps, working, warmFirst, worked, workedSets, topSet } from "../src/lib/math.ts";
import { volumeOf, setsForWeek, rampTargets, suggestSets, diffSets } from "../src/lib/volplan.ts";
import { expand, expandLayouts } from "../src/lib/expand.ts";
import { setFormulas, est1rm, weightForReps, checkFormula, compile, score, parseWarm } from "../src/lib/formulas.ts";

await loadGreek();

let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };

// synthetic video: textured plate moving in a squat-like path, 3 reps, 30 fps
const W = 320, H = 240, R = 22, fps = 30;
const frame = (cx, cy) => {
  const d = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const dist = Math.hypot(x - cx, y - cy);
    let v = 40 + ((x * 7 + y * 13) % 11); // background texture
    if (dist < R) v = 200 - dist * 2 + (Math.atan2(y - cy, x - cx) > 0 ? 25 : -25); // plate with a marking
    if (dist < 4) v = 20;
    const i = (y * W + x) * 4; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255;
  }
  return toGray(d, W, H);
};
const truth = [];
const N = fps * 9;
for (let k = 0; k < N; k++) { const t = k / fps; const rep = 0.5 - 0.5 * Math.cos((2 * Math.PI * t) / 3); truth.push({ x: 160 + 3 * Math.sin(t * 2), y: 60 + 110 * rep }); }
const tr = new Tracker(frame(truth[0].x, truth[0].y), truth[0].x, truth[0].y, R);
const track = [{ t: 0, x: truth[0].x, y: truth[0].y }];
let maxErr = 0;
for (let k = 1; k < N; k++) { const s = tr.step(frame(truth[k].x, truth[k].y)); track.push({ t: k / fps, x: s.x, y: s.y }); maxErr = Math.max(maxErr, Math.hypot(s.x - truth[k].x, s.y - truth[k].y)); }
ok(maxErr < 1.5, `tracker follows the plate, max error ${maxErr.toFixed(2)} px`);
// plate radius 22 px = 0.225 m
const a = analyze(track, 0.225 / R);
ok(a.reps.length === 3, `3 reps found, got ${a.reps.length}`);
const rom = 110 * (0.225 / R);
ok(a.reps.every((r) => Math.abs(r.rom - rom) < 0.04), `ROM about ${rom.toFixed(2)} m: ${a.reps.map((r) => r.rom).join(", ")}`);
ok(a.reps.every((r) => Math.abs(r.mcv - rom / 1.5) < 0.08), `mean concentric velocity about ${(rom / 1.5).toFixed(2)} m/s: ${a.reps.map((r) => r.mcv).join(", ")}`);
ok(a.pts.length <= 140 && a.pts.length > 20, `stored path is ${a.pts.length} points`);

// templates
for (const t of TEMPLATES) {
  const g = buildSplit(t, { freq: 4, upper: 3, lower: 2 }, "m9");
  const names = g.meso.weeks[0].sessions.map((s) => s.name);
  ok(new Set(names).size === names.length && g.meso.weeks.length === 5 && g.split.length === 7, `${t.name}: ${names.join(", ")}`);
  ok(g.meso.weeks.every((w) => w.sessions.every((s) => s.items.every((i) => i.sets >= 1 && i.exercise))), `${t.name}: items valid`);
}
const ul = buildSplit(TEMPLATES.find((t) => t.id === "ul-x-y"), { freq: 3, upper: 3, lower: 2 }, "m9");
ok(ul.meso.weeks[0].sessions.filter((s) => s.name.startsWith("Upper")).length === 3 && ul.meso.weeks[0].sessions.filter((s) => s.name.startsWith("Lower")).length === 2, "3 upper 2 lower");
for (const n of [2, 3, 4, 5, 6]) ok(buildSplit(TEMPLATES[0], { freq: n, upper: 1, lower: 1 }, "m9").meso.weeks[0].sessions.length === n, `full body ${n}x`);

// programs
const m = { squat: 150, bench: 100, deadlift: 180, ohp: 60 };
for (const p of PROGRAMS) {
  const g = p.build("m9");
  const names = g.meso.weeks[0].sessions.map((s) => s.name);
  ok(new Set(names).size === names.length && g.meso.weeks.length === p.weeks, `${p.name}: ${names.join(", ")}`);
}
const tm = trainingMaxes(PROGRAMS.find((p) => p.id === "531"), m);
ok(tm.squat === 135 && tm.bench === 90, `5/3/1 training max 90%: ${JSON.stringify(tm)}`);
const w1 = PROGRAMS.find((p) => p.id === "531").build("m9").meso.weeks[0].sessions[3].items[0];
ok(w1.scheme.length === 8 && w1.scheme[2].amrap, `5/3/1 week 1 squat: ${w1.desc}`);

// PR engine
const set = (w, r, done = true) => ({ weight: w, reps: r, myo: [], done });
const ses = (id, mesoN, week, sets) => ({ id, athleteId: "me", meso: "m" + mesoN, week, name: "A", date: null, status: "done", exercises: [{ letter: "A", exercise: "Bench", unit: "kg", rir: 2, note: null, sets }] });
const hist = [ses("a", 1, 1, [set(100, 5), set(100, 4)]), ses("b", 1, 2, [set(100, 6)])];
const ctx = { mesoStart: null, split: [] };
const kinds = (cur) => sessionPrs(cur, [...hist, cur], [], ctx).map((p) => p.kind).sort().join(",");
ok(kinds(ses("c", 1, 3, [set(100, 7)])) === "e1rm,rep", `rep and e1rm PR: ${kinds(ses("c", 1, 3, [set(100, 7)]))}`);
ok(kinds(ses("c", 1, 3, [set(105, 3)])) === "e1rm,weight" || kinds(ses("c", 1, 3, [set(105, 3)])) === "weight", `weight PR: ${kinds(ses("c", 1, 3, [set(105, 3)]))}`);
ok(kinds(ses("c", 1, 3, [set(100, 5)])) === "", "no PR when equal or lower");
ok(kinds(ses("c", 1, 3, [set(90, 8)])) === "e1rm" || kinds(ses("c", 1, 3, [set(90, 8)])) === "rep,e1rm" || kinds(ses("c", 1, 3, [set(90, 8)])).includes("rep"), `heavier history beaten at lower load: ${kinds(ses("c", 1, 3, [set(90, 8)]))}`);
const bwHist = [{ id: "1", athleteId: "me", date: "2026-01-01", kg: 80 }];
const dated = (id, w, wk) => ({ ...ses(id, 1, wk, [set(w, 5)]), date: "2026-02-01" });
const h2 = [dated("x", 100, 1)];
const cur = dated("y", 105, 2);
const rel = sessionPrs(cur, [...h2, cur], bwHist, ctx).map((p) => p.kind);
ok(rel.includes("relative") && rel.includes("bwband"), `bodyweight PRs: ${rel}`);

// spreadsheet cell parsing
const p1 = parseSets("100x8 100x8 95x9");
ok(p1 && p1.length === 3 && p1[2].weight === 95 && p1[2].reps === 9, "sheet cell: three sets");
const p2 = parseSets("60x12+4+3, 55 x 10");
ok(p2 && p2.length === 2 && p2[0].myo.join() === "4,3" && p2[1].weight === 55, "sheet cell: myo reps and commas");
ok(parseSets("abc") === null && parseSets("100x") === null, "sheet cell: rejects junk");
ok(parseSets("62.5x8")?.[0].weight === 62.5, "sheet cell: decimal weight");
// custom program expansion
const base = [{ name: "A", items: [{ letter: "A", exercise: "Squat", sets: 4, repLo: 5, repHi: 8, rir: 2 }, { letter: "B", exercise: " ", sets: 3, repLo: 8, repHi: 12, rir: 2 }] }];
const ex = expand(base, 5, 3, 1, true);
ok(ex.length === 5 && ex[0].sessions[0].items[0].rir === 3 && ex[3].sessions[0].items[0].rir === 1, "custom block: RIR ramps");
ok(ex[4].sessions[0].items[0].sets === 2 && ex[4].sessions[0].items[0].rir === 4, "custom block: deload halves sets");
ok(ex[0].sessions[0].items.length === 1, "custom block: blank exercises dropped");

// formulas
ok(Math.abs(est1rm(100, 5) - 116.667) < 0.01, "e1RM epley default");
setFormulas({ e1rm: "brzycki" });
ok(Math.abs(est1rm(100, 5) - 112.5) < 0.01, "e1RM brzycki");
ok(Math.abs(weightForReps(est1rm(100, 8), 8) - 100) < 0.01, "rep max inverts the formula");
setFormulas({ e1rm: "custom", custom: "w * (1 + 0.03 * r)" });
ok(Math.abs(est1rm(100, 5) - 115) < 0.01, "e1RM custom formula");
ok(checkFormula("w *") !== null && checkFormula("process.exit()") !== null && checkFormula("w * (1 + r / 30)") === null, "custom formula validation");
ok(compile("2 ^ 3 ^ 2")(0, 0) === 512 && compile("-w + 10")(4, 0) === 6, "expression precedence");
setFormulas({ e1rm: "epley", useRir: true });
ok(Math.abs(est1rm(100, 5 + 2) - 123.33) < 0.01, "rir option uses effective reps");
setFormulas(undefined);
const d = score(500, 80, "m", "dots"), w = score(500, 80, "m", "wilks"), g = score(500, 80, "m", "ipf");
ok(d > 300 && d < 400 && w > 300 && w < 450 && g > 60 && g < 90, `scores in range: ${d.toFixed(1)} ${w.toFixed(1)} ${g.toFixed(1)}`);
ok(parseWarm("40%x8, 60 x 5")?.length === 2 && parseWarm("junk") === null, "warm-up parsing");

{
  const L = (...l) => l.map((letter) => ({ letter }));
  ok(relabel(L("A", "B", "C")).map((x) => x.letter).join() === "A1,B1,C1", "relabel turns old A B C into A1 B1 C1");
  const ss = linkPrev(L("A1", "B1", "C1"), 1, true);
  ok(ss.map((x) => x.letter).join() === "A1,A2,B1", "link makes a superset and renumbers");
  const tri = linkPrev(ss, 2, true);
  ok(tri.map((x) => x.letter).join() === "A1,A2,A3", "superset of three");
  ok(linkPrev(tri, 1, false).map((x) => x.letter).join() === "A1,B1,B2", "unlink splits the group at that exercise");
  ok(runs(L("A1", "A2", "B1")).map((r) => `${r.size}${r.last ? "L" : ""}`).join() === "2,2L,1L", "runs mark group ends");
  ok(runs(L("1", "2")).every((r) => r.size === 1), "digit-only legacy letters are not supersets");
  // sets of two or more exercises inside a superset: A1.1 A1.2 then A2.1 A2.2
  const four = L("A1", "B1", "C1", "D1");
  const j1 = joinPrev(linkPrev(four, 1, true), 1, true);
  ok(j1.map((x) => x.letter).join() === "A1.1,A1.2,B1,C1", "join puts the exercise in the set above, one superset group");
  const j2 = joinPrev(linkPrev(linkPrev(j1, 2, true), 3, true), 3, true);
  ok(j2.map((x) => x.letter).join() === "A1.1,A1.2,A2.1,A2.2", "two sets of two exercises");
  ok(runs(j2).map((r) => `${r.size}/${r.slot}.${r.sub}/${r.subs}`).join() === "4/0.0/2,4/0.1/2,4/1.0/2,4/1.1/2", "runs report set and place in set");
  ok(relabel(j2).map((x) => x.letter).join() === "A1.1,A1.2,A2.1,A2.2", "relabel keeps the sets");
  ok(joinPrev(j2, 1, false).map((x) => x.letter).join() === "A1,A2,A3.1,A3.2", "unjoin splits the set at that exercise");
  ok(joinPrev(j2, 2, true).map((x) => x.letter).join() === "A1.1,A1.2,A1.3,A1.4", "join takes the whole set below along");
  ok(linkPrev(j2, 2, false).map((x) => x.letter).join() === "A1.1,A1.2,B1.1,B1.2", "unlink keeps a set together");
  ok(linkPrev(j2, 3, false).map((x) => x.letter).join() === "A1.1,A1.2,A2,B1", "unlink in the middle of a set cuts it");
  ok(relabel(L("A1.1", "A1.2", "B1")).map((x) => x.letter).join() === "A1.1,A1.2,B1", "plain list with a set");
  ok(relabel(L("A2.1")).map((x) => x.letter).join() === "A1", "a lone member loses its second number");
  ok(joinPrev(L("A1", "B1"), 0, true).map((x) => x.letter).join() === "A1,B1", "first item cannot join");
  // order: Curl x2, Hammer x1, Pushdown x3, Overhead x4
  const ord = roundOrder([2, 1, 3, 4]);
  ok(ord.map((o) => `${o.m}${o.end ? "|" : ""}`).join(" ") === "0 1 2 3| 0 2 3| 2 3| 3|", "round order drops members that ran out of sets");
  ok(ord.length === 10 && ord.filter((o) => o.end).length === 4, "every set once, rest after each round");
  ok(muscleColor("Chest") === "#f4b183" && muscleColor("Quads") === "#8fd3c8" && muscleColor("Adductors") === "#bfbfbf" && muscleColor("Peroneals") === "#d5a6bd" && muscleColor("Calves") === muscleColor("Soleus"), "muscle colours follow the Log 4 legend");
}
for (const t of TEMPLATES) {
  const y = sampleYear(t, new Date("2026-11-15T12:00:00"));
  const dates = y.sessions.map((s) => s.date).sort();
  const ids = new Set(y.sessions.map((s) => s.id));
  const span = (new Date(dates[dates.length - 1]) - new Date(dates[0])) / 864e5;
  ok(y.sessions.length > 80 && ids.size === y.sessions.length && span > 330 && dates[dates.length - 1] <= "2026-11-15" && y.mesos.length === 11 && y.bodyweight.length > 45, `sample year ${t.id}: ${y.sessions.length} sessions over ${Math.round(span)} days`);
  ok(y.sessions.every((s) => s.exercises.every((e) => e.sets.every((x) => x.reps > 0 && (x.weight === null || x.weight > 0)))), `sample year ${t.id} sets valid`);
}
{
  const t = TEMPLATES.find((x) => x.id === "ulab");
  const g = buildSplit(t, { freq: 3, upper: 3, lower: 3 }, "mX");
  const seq = (sp) => sp.map((r) => r.session).join(",");
  ok(seq(g.meso.weeks[0].split) === "Upper A 1,Lower A 1,Upper B,Lower B,Upper A 2,Lower A 2,Rest", "A/B week 1: " + seq(g.meso.weeks[0].split));
  ok(seq(g.meso.weeks[1].split) === "Upper B 1,Lower B 1,Upper A,Lower A,Upper B 2,Lower B 2,Rest", "A/B week 2: " + seq(g.meso.weeks[1].split));
  ok(g.meso.weeks[2].split && seq(g.meso.weeks[2].split) === seq(g.meso.weeks[0].split) && g.meso.weeks[4].sessions.length === 6, "A/B rotates every two weeks");
  const names = g.meso.weeks[0].sessions.map((s) => s.name); ok(new Set(names).size === 6, "A/B week sessions have unique names");
}
{
  const D = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const mk = (n) => ({ name: n, items: [{ letter: "A", exercise: n + " lift", sets: 3, repLo: 8, repHi: 12, rir: 2 }] });
  const lay = (...x) => D.map((day, i) => ({ day, session: x[i] ?? "Rest", emphasis: "" }));
  const r = expandLayouts([mk("Ua"), mk("La")], 4, 3, 1, false, lay("Ua", "La", "Ua", "La"), lay("La", "Ua"));
  const names = (w) => w.sessions.map((s) => s.name).join();
  ok(names(r.weeks[0]) === "Ua 1,La 1,Ua 2,La 2" && r.weeks[0].split, "builder: repeated sessions are numbered");
  ok(names(r.weeks[1]) === "La,Ua" && r.weeks[1].split[0].session === "La", "builder: even weeks use the second layout");
  const plain = expandLayouts([mk("Ua"), mk("La")], 2, 3, 1, false, lay("Ua", "La"), null);
  ok(!plain.weeks[0].split && names(plain.weeks[0]) === "Ua,La", "builder: plain week stays unchanged");
}
{
  ok(gr("Week 2 of 5") === "Εβδομάδα 2 από 5" && gr("6 exercises, 12 sets, Chest, shoulders, triceps") === "6 ασκήσεις, 12 σετ, Στήθος, ώμοι, τρικέφαλοι", "greek: numbers in text");
  ok(gr(" Train ") === " Προπόνηση " && gr("Not a known string") === "Not a known string", "greek: spacing kept, unknown stays English");
  const tech = DEFAULT_RIR_TYPES[0]; // 6 to 3
  const seq = [1, 2, 3, 4, 5].map((w) => rirForType(tech, w, 5, true));
  ok(seq.join() === "6,5,4,3,7", "RIR type moves first week to last, deload above start: " + seq);
  ok(rirForType(DEFAULT_RIR_TYPES[2], 4, 5, true) === 0 && rirForType(DEFAULT_RIR_TYPES[1], 1, 4, false) === 4, "RIR type ends");
  const withTypes = expand([{ name: "A", items: [{ letter: "A", exercise: "Curl", sets: 3, repLo: 8, repHi: 12, rir: 2, rirType: "isolation" }, { letter: "B", exercise: "Press", sets: 3, repLo: 6, repHi: 10, rir: 2 }] }], 5, 3, 1, true, DEFAULT_RIR_TYPES);
  ok(withTypes.map((w) => w.sessions[0].items[0].rir).join() === "3,2,1,0,4" && withTypes.map((w) => w.sessions[0].items[1].rir).join() === "3,2,2,1,4", "typed items follow their type, others the program default");
  const pull = { letter: "A", exercise: "Pull-Up", unit: "kg", rir: 1, note: null, bwf: 1, bw: 80, sets: [{ weight: -20, reps: 8, myo: [] }, { weight: 0, reps: 5, myo: [] }] };
  ok(kgLoad(pull, pull.sets[0]) === 60 && kgLoad(pull, pull.sets[1]) === 80, "assisted pull-up counts bodyweight minus assistance");
  const sled = { letter: "A", exercise: "Leg Press", unit: "kg", rir: 1, note: null, base: 45, sets: [{ weight: 100, reps: 10, myo: [] }] };
  ok(kgLoad(sled, sled.sets[0]) === 145 && bestE1rm(sled) > 145, "machine base weight is added");
  const wt = (ex) => ex === "Bench" ? [["Chest", 1], ["Triceps", 0.33]] : [["Biceps", 1]];
  const vol = setsPerMuscle([{ id: "s", meso: "m1", week: 1, exercises: [{ exercise: "Bench", sets: [{ reps: 8 }, { reps: 8 }, { reps: 8 }] }] }], "m1", 1, wt);
  ok(vol.Chest === 3 && Math.abs(vol.Triceps - 0.99) < 1e-9, "contributor muscles earn a share of each set");
  ok(suggestContrib("Barbell Bench Press", "Chest")?.["Triceps (long head)"] === 0.33 && suggestContrib("Lat Pulldown", "Mid Back")?.Biceps === 0.33, "contributor suggestions");
}
{
  const W = (ex) => ({ Bench: [["Chest", 1], ["Triceps", 0.33]], Fly: [["Chest", 1]], Pushdown: [["Triceps", 1]], Squat: [["Quads", 1], ["Glutes", 0.5]] })[ex] ?? [[ex, 1]];
  const mk = (ex, sets, extra = {}) => ({ letter: "A1", exercise: ex, sets, repLo: 8, repHi: 12, rir: 2, ...extra });
  const sess = [{ name: "Push", items: [mk("Bench", 3), mk("Fly", 3), mk("Pushdown", 3)] }, { name: "Legs", items: [mk("Squat", 4, { pct: 0.8 })] }];
  const v0 = volumeOf(sess, W);
  ok(Math.abs(v0.Chest - 6) < 1e-9 && Math.abs(v0.Triceps - (3 + 0.99)) < 1e-9 && v0.Glutes === 2, "volume counts contributors by fraction");
  ok([1, 2, 3, 4, 5].map((w) => setsForWeek({ sets: 3, setsEnd: 6 }, w, 5, true)).join() === "3,4,5,6,3", "sets ramp to the last build week, half in the deload");
  ok(rampTargets(10, 16, 5, true).join() === "10,12,14,16,8", "weekly muscle targets ramp: " + rampTargets(10, 16, 5, true));
  const out = suggestSets(sess, { Chest: 12, Triceps: 6 }, W);
  const v1 = volumeOf(out, W);
  ok(Math.abs(v1.Chest - 12) <= 0.5 && Math.abs(v1.Triceps - 6) <= 0.7, `solver lands near the targets: chest ${v1.Chest.toFixed(2)} triceps ${v1.Triceps.toFixed(2)}`);
  ok(out[1].items[0].sets === 4 && out.flatMap((s) => s.items).every((i) => i.sets >= 1 && i.sets <= 12), "solver leaves percentage lifts alone and keeps sets in range");
  ok(diffSets(sess, out).length > 0 && diffSets(sess, sess).length === 0, "diff lists the changes");
  const dec = suggestSets(sess, { Chest: 3 }, W);
  ok(volumeOf(dec, W).Chest < 6 && volumeOf(dec, W).Chest >= 2, "solver can also lower volume");
  const e = expand([{ name: "A", items: [mk("Fly", 3, { setsEnd: 6 })] }], 5, 3, 1, true);
  ok(e.map((w) => w.sessions[0].items[0].sets).join() === "3,4,5,6,3", "expand applies the per-exercise set ramp");
}
{
  const plain = { weight: 60, reps: 10, myo: [] }, myo = { weight: 60, reps: 10, myo: [4, 3, 3] }, armed = { weight: 60, reps: 10, myo: [], myoOn: true };
  ok(!isMyo(plain) && isMyo(myo) && isMyo(armed), "myo-rep sets are recognised");
  ok(setCredit(plain) === 1 && setCredit(myo) === 1, "default: every set, myo or not, counts as one");
  ok(setCredit(myo, { set: 0.5, mini: 0 }) === 0.5 && setCredit(plain, { set: 0.5, mini: 0 }) === 1, "a myo set can count as half a set");
  ok(Math.abs(setCredit(myo, { set: 1, mini: 0.25 }) - 1.75) < 1e-9, "each mini-set can add to the credit");
  ok(repsText({ reps: 10, myo: [4, 0, 3] }) === "10+4+3", "empty mini-sets are not shown");
  const S = (weight, reps, myo = [], x = {}) => ({ weight, reps, myo, ...x });
  ok(setsSummary([S(12, 12), S(12, 10), S(12, 7, [3, 2])]) === "12x12,10,7+3+2", "collapsed summary lists every set");
  ok(setsSummary([S(60, 8), S(60, 8), S(62.5, 6)]) === "60x8,8 62.5x6", "weights group");
  ok(setsSummary([S(10, null), S(10, null)]) === "", "nothing logged, no summary");
  ok(setsSummary([S(10, 8, [], { sides: { l: 8, r: 9 } })]) === "10x8/9", "one-sided sets show left/right");
  ok(repsLabel(S(10, 8, [], { sides: { l: 8, r: 9 }, first: "R" })) === "R9 L8", "first side comes first");
  ok(setsLine([S(60, 8), S(60, null), S(20, 8, [], { sides: { l: 8, r: 9 } })]) === "60x8 20x8/9", "live line skips sets with no reps");
  const was = muscleColor("Chest"); setMuscleColors({ Chest: "#112233" });
  ok(muscleColor("Chest") === "#112233" && muscleColor("Quads") === "#8fd3c8", "a custom colour wins, others keep the default");
  setMuscleColors(undefined); ok(muscleColor("Chest") === was, "reset restores the default");
  ok(sidesReps({ l: 8, r: 9 }) === 8 && sidesReps({ l: null, r: 9 }) === 9 && sidesReps({ l: null, r: null }) === null, "weaker side counts");
  const W = (e) => [[e, 1]];
  const sess = [{ id: "s", meso: "m1", week: 1, exercises: [{ exercise: "Curl", sets: [plain, plain, myo] }] }];
  ok(setsPerMuscle(sess, "m1", 1, W).Curl === 3 && setsPerMuscle(sess, "m1", 1, W, { set: 0.5, mini: 0 }).Curl === 2.5, "weekly volume follows the myo setting");
}
{
  // warm-up sets: kept in the log, never counted
  const W = (e) => [[e, 1]];
  const set = (weight, reps, extra = {}) => ({ weight, reps, myo: [], ...extra });
  const mixed = [set(40, 8, { warm: true }), set(60, 5, { warm: true }), set(100, 5), set(100, 4)];
  ok(working(mixed).length === 2 && working(mixed).every((x) => !x.warm), "working() drops warm-up sets");
  ok(warmFirst([set(100, 5), set(40, 8, { warm: true }), set(110, 3), set(60, 5, { warm: true })]).map((x) => x.weight).join() === "40,60,100,110", "warm-ups sort before working sets, each group in order");
  ok(!worked(set(40, 8, { warm: true })) && worked(set(40, 8)), "a warm-up set is not a worked set");
  const ex = { letter: "A", exercise: "Bench", unit: "kg", rir: 2, note: null, sets: mixed };
  ok(workedSets(ex).length === 2 && topSet(ex).weight === 100, "top set and worked sets skip warm-ups");
  ok(bestE1rm({ ...ex, sets: [set(150, 3, { warm: true }), set(100, 5)] }) === bestE1rm({ ...ex, sets: [set(100, 5)] }), "a heavy warm-up does not move e1RM");
  ok(bestE1rm({ ...ex, sets: [set(60, 5, { warm: true })] }) === null && topSet({ ...ex, sets: [set(60, 5, { warm: true })] }) === null, "only warm-ups: no e1RM and no top set");
  const mk = (sets) => [{ id: "s", meso: "m1", week: 1, exercises: [{ exercise: "Bench", sets }] }];
  ok(setsPerMuscle(mk(mixed), "m1", 1, W).Bench === 2 && setsPerMuscle(mk([set(60, 5, { warm: true })]), "m1", 1, W).Bench === undefined, "weekly volume ignores warm-ups");
  ok(setsLine(mixed) === "100x5 100x4" && setsSummary(mixed) === "100x5,4", "set lines show working sets only");
  const day = (id, week, sets) => ({ id, athleteId: "a", meso: "m1", week, name: "Upper 1", date: null, status: "done", exercises: [{ letter: "A", exercise: "Bench", unit: "kg", rir: 2, note: null, sets }] });
  const hist = [day("h1", 1, [set(100, 5)])];
  const ctx = { mesoStart: null, split: [] };
  ok(sessionPrs(day("n1", 2, [set(140, 5, { warm: true })]), hist, [], ctx).length === 0, "a warm-up heavier than the record is not a PR");
  ok(sessionPrs(day("n2", 2, [set(140, 5, { warm: true }), set(105, 5)]), hist, [], ctx).some((p) => p.kind === "weight" && p.set === 0), "a real PR is still found, numbered among working sets");
}
console.log(fails ? `\n${fails} failed` : "\nall passed");
process.exit(fails ? 1 : 0);

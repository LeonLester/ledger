import { applyBatch } from "../src/lib/libedit";
import { regionOf, ALL_MUSCLES, REGION_NAMES } from "../src/data/muscleCatalog";
import { coarse } from "../src/lib/muscles";
import { muscleColor } from "../src/lib/groups";
let fail = 0;
const ok = (c, m) => { if (c) console.log("ok", m); else { fail++; console.log("FAIL", m); } };
const d = { name: "Cable row", muscle: "Mid Back", unit: "kg", increment: 2.5, contrib: { Biceps: 0.33, Lats: 0.5 } };

ok(new Set(ALL_MUSCLES).size === ALL_MUSCLES.length, "no muscle listed twice");
ok(ALL_MUSCLES.every((m) => REGION_NAMES.includes(regionOf(m))), "every catalogue muscle has a region");
ok(regionOf("Upper Pec") === "Chest" && regionOf("Rear Delt") === "Shoulders" && regionOf("Peroneals") === "Other", "typed muscles are placed by their words");
ok(coarse("Upper Chest") === "Chest" && coarse("Traps (Upper)") === "Back" && coarse("Glute Med") === "Glutes" && coarse("Soleus") === "Calves" && coarse("Brachialis") === "Biceps" && coarse("Biceps Femoris") === "Hamstrings" && coarse("Obliques") === "Core", "new muscles map to a volume landmark group");
ok(muscleColor("Upper Chest") === muscleColor("Chest") && muscleColor("Glute Max") === muscleColor("Glutes") && muscleColor("Biceps Femoris") === muscleColor("Hamstrings") && muscleColor("Rhomboids") === muscleColor("Mid Back"), "new muscles share their group colour");

const a = applyBatch(d, { muscle: "Rhomboids" });
ok(a.muscle === "Rhomboids" && a.contrib.Biceps === 0.33, "primary muscle changes, secondary stays");
ok(applyBatch(d, { muscle: "Lats" }).contrib.Lats === undefined, "new primary leaves the secondary list");
ok(applyBatch(d, { secondary: { mode: "add", rows: [{ m: "Rear Delts", f: 0.25 }, { m: "Biceps", f: 0.5 }] } }).contrib.Biceps === 0.5, "add overrides an existing share");
const r = applyBatch(d, { secondary: { mode: "replace", rows: [{ m: "Forearms", f: 0.25 }] } });
ok(Object.keys(r.contrib).join() === "Forearms", "replace keeps only the new ones");
ok(Object.keys(applyBatch(d, { secondary: { mode: "remove", rows: [{ m: "Biceps", f: 0 }] } }).contrib).join() === "Lats", "remove takes named muscles off");
ok(applyBatch(d, { secondary: { mode: "clear", rows: [] } }).contrib === undefined, "clear drops all");
ok(applyBatch({ ...d, name: "Barbell Bench Press", muscle: "Chest", contrib: undefined }, { secondary: { mode: "suggest", rows: [] } }).contrib?.["Triceps (long head)"] === 0.33, "suggest fills the usual muscles");
ok(applyBatch(d, { secondary: { mode: "suggest", rows: [] } }).contrib.Biceps === 0.33, "suggest keeps current ones when it has nothing better to offer");
const u = applyBatch(d, { uni: true, unit: "lb", bwf: 0.5, base: 20, rest: 90 });
ok(u.uni && u.unit === "lb" && u.increment !== 2.5 && u.bwf === 0.5 && u.base === 20 && u.rest === 90, "sides, unit, bodyweight, base, rest apply; default step follows the unit");
ok(applyBatch({ ...d, base: 20, bwf: 1 }, { base: 0, bwf: 0 }).base === undefined, "0 clears base and bodyweight share");
ok(applyBatch(d, {}).muscle === "Mid Back" && d.contrib.Lats === 0.5, "empty patch changes nothing and input stays untouched");
process.exit(fail ? 1 : 0);

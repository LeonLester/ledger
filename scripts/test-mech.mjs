import { extraLoad, fitOf, pickVariant, repTable, resFit, trueRes, variantText, weightFor, withVariant } from "../src/lib/mech.ts";
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
const near = (a, b, e = 0.05) => Math.abs(a - b) <= e;
const lp = fitOf({ ma: { dxVer: 71, dx: 100 } });
ok(near(trueRes(lp, 100), 71), "leg press 45 degrees, 100 kg feels like 71");
ok(near(weightFor(lp, 71), 100), "71 kg true resistance needs 100 kg");
ok(fitOf({}) === null && fitOf({ ma: { dxVer: 0, dx: 5 } }) === null, "no data gives no fit");
const lev = fitOf({ lever: { loadArm: 200, userArm: 100, start: 0, end: 0.0001, offset: 0, armMass: 0, armCom: 0, path: "arc", pull: 90 } });
ok(near(lev.a, 2, 0.001) && near(lev.b, 0, 0.001), "lever with equal-ish angles: arm ratio 2");
const lev2 = fitOf({ lever: { loadArm: 100, userArm: 100, start: 0, end: 0.0001, offset: 0, armMass: 10, armCom: 100, path: "arc", pull: 90 } });
ok(near(trueRes(lev2, 50), 60, 0.01) && near(weightFor(lev2, 60), 50, 0.01), "arm mass adds a constant");
ok(extraLoad({ base: 40, bwf: 0.25, bw: 80 }) === 60 && extraLoad({}) === 0, "tare weight and bodyweight share add up");
const xl = extraLoad({ base: 40 });
ok(near(trueRes(lp, 100, xl), 99.4, 0.01) && near(weightFor(lp, 99.4, xl), 100, 0.05), "leg press with a 40 kg sled: (100 + 40) x 0.71");
const assist = resFit(undefined, extraLoad({ bwf: 1, bw: 80 }));
ok(near(trueRes(assist, -30, 80), 50) && near(weightFor(assist, 50, 80), -30), "assisted pull-up: 80 kg bodyweight with -30 assistance is 50");
ok(resFit(undefined, 0) === null, "no extras, no column");
const e1 = (w, r) => (r <= 1 ? w : w * (1 + r / 30)), at = (e, n) => (n <= 1 ? e : e / (1 + n / 30));
const t1 = repTable({ weight: 100, reps: 5 }, { fit: null, extra: 0, inc: 2.5, e1, at });
ok(near(t1.e1, 116.67, 0.01) && t1.rows[0].weight === 117.5 && t1.rows[4].weight === 100, "rep table: 100 x 5 round trips, 1RM about 117.5");
ok(t1.rows[4].trust === "high" && t1.rows[7].trust === "mid" && t1.rows[14].trust === "low", "trust fades with distance from the tested reps");
const pu = repTable({ weight: 0, reps: 8 }, { fit: resFit(undefined, 80), extra: 80, inc: 1, e1, at });
ok(near(pu.e1, 101.33, 0.01) && pu.rows[0].weight === 21, "pull-up at 80 kg bodyweight for 8: 1RM needs +21 added");
// machine variants: one calf raise, two machines that count load differently
const calf = { name: "Calf raise", muscle: "Calves", unit: "kg", increment: 2.5, variants: [
  { id: "smith", machine: "Smith machine", gym: "Main", label: "left, more friction", load: { bwf: 1 } },
  { id: "lp", machine: "Leg press (45 degree)", brand: "Hammer Strength", gym: "Main", load: { base: 40, ma: { dxVer: 71, dx: 100 } } },
  { id: "home", machine: "Cable stack", gym: "Home" },
] };
ok(withVariant(calf, undefined) === calf && withVariant(calf, "home") === calf, "no variant, or a variant without its own load, keeps the exercise's maths");
const sm = withVariant(calf, "smith");
ok(sm.bwf === 1 && !sm.base && !sm.ma, "Smith counts bodyweight");
ok(near(trueRes(resFit(withVariant(calf, "lp"), 40), 100, 40), 99.4, 0.01), "leg press variant uses its sled and mechanical advantage");
ok(resFit(sm, extraLoad({ bwf: sm.bwf, bw: 80 })).a === 1 && extraLoad({ bwf: 1, bw: 80 }) === 80, "Smith: true resistance is bar plus bodyweight");
ok(pickVariant(calf, { variant: "lp" }, "Main") === "lp", "the machine used last time is kept");
ok(pickVariant(calf, { variant: "lp" }, "Home") === "home", "another gym offers only its own machines, so a machine from the main gym is not kept");
ok(pickVariant(calf, null, "Main") === undefined && pickVariant({ ...calf, variants: [calf.variants[0]] }, null, "Main") === "smith", "one machine in the gym is chosen for you, two are left to you");
ok(pickVariant({ name: "x" }, null) === undefined, "no variants, nothing picked");
ok(variantText(calf.variants[1]) === "Leg press (45 degree), Hammer Strength, Main", "variant text lists machine, brand and gym");
console.log(fails ? `${fails} failed` : "all passed"); process.exit(fails ? 1 : 0);

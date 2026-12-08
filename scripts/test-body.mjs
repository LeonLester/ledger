import { change, isActive, mergeBody, rolling, seriesOf, sortPains } from "../src/lib/body.ts";
let bad = 0;
const ok = (c, m) => { console.log(`${c ? "ok  " : "FAIL"} ${m}`); if (!c) bad++; };
const a = mergeBody(undefined, "u", "2026-12-01", { kg: 82.46, restHr: 54, waist: 85.04 }, 5);
ok(a && a.id === "2026-12-01" && a.kg === 82.5 && a.waist === 85 && a.restHr === 54, "rounds to the field's decimals and keys the day by its date");
const b = mergeBody(a, "u", "2026-12-01", { restHr: null, note: "  slept badly  " }, 6);
ok(b && b.restHr === undefined && b.kg === 82.5 && b.note === "slept badly" && b.updated === 6, "null clears one number, the rest stays, notes are trimmed");
ok(mergeBody(b, "u", "2026-12-01", { kg: null, waist: null, note: "" }, 7) === null, "a day with nothing left is dropped");
ok(mergeBody(undefined, "u", "2026-12-01", { kg: 5, restHr: 500, waist: NaN }) === null, "values out of range are ignored");
const rows = [
  { id: "d1", athleteId: "u", date: "2026-12-01", updated: 1, kg: 80 },
  { id: "d2", athleteId: "u", date: "2026-12-03", updated: 1, kg: 81 },
  { id: "d3", athleteId: "u", date: "2026-12-02", updated: 1, restHr: 55 },
  { id: "d4", athleteId: "u", date: "2026-12-09", updated: 1, kg: 79 },
];
ok(seriesOf(rows, "kg").map((p) => p.date).join() === "2026-12-01,2026-12-03,2026-12-09", "series skips days without the number and sorts by date");
const roll = rolling(seriesOf(rows, "kg"), 7);
ok(Math.abs(roll[1].v - 80.5) < 1e-9 && roll[2].v === 80, "7 day average only uses days inside the window");
const c = change(seriesOf(rows, "kg"), 30);
ok(c.latest === 79 && c.delta === -1 && c.since === "2026-12-01", "change falls back to the first entry when history is short");
ok(change([], 30) === null, "no data, no change");
const p = (id, level, resolved, date = "2026-12-01") => ({ id, athleteId: "u", date, updated: 1, area: "Knee", level, kind: "pain", note: "", resolved });
const sorted = sortPains([p("a", 2), p("b", 8), p("c", 0, "2026-12-05"), p("d", 5)]);
ok(sorted.map((x) => x.id).join() === "b,d,a,c", "active pains worst first, resolved last");
ok(isActive(p("x", 1)) && !isActive(p("y", 1, "2026-12-02")), "resolved means not active");
console.log(bad ? `${bad} FAILED` : "body tests ok"); process.exit(bad ? 1 : 0);

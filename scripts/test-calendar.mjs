// Run with: npm test (bundled by esbuild first)
import { addDays, anchorOf, cleanSchedule, convertLayout, cycleOf, diffDays, dow, entriesBetween, fold, googleLink, ics, monday, monthDays, place, planned, plannedDate, putPlanned, remove, shiftLater, span, todayISO, addMonths, addWorkout, EMPTY, isDate } from "../src/lib/calendar.ts";

let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };

// dates
ok(dow("2026-12-07") === 0 && dow("2026-12-13") === 6, "Monday is 0, Sunday is 6");
ok(addDays("2026-12-28", 5) === "2027-01-02" && addDays("2026-03-29", 1) === "2026-03-30", "adding days crosses a year and a clock change");
ok(diffDays("2026-12-10", "2026-12-07") === 3 && monday("2026-12-10") === "2026-12-07" && monday("2026-12-13") === "2026-12-07", "difference and Monday of the week");
ok(isDate("2026-02-28") && !isDate("2026-02-30") && !isDate("2026-2-3") && !isDate(null), "date check");
ok(addMonths("2026-12-01", 1) === "2027-01-01" && addMonths("2026-01-15", -1) === "2025-12-01", "months");
const grid = monthDays("2026-12-15");
ok(grid.length % 7 === 0 && grid[0] === "2026-11-30" && grid[grid.length - 1] === "2027-01-03" && dow(grid[0]) === 0, `month grid starts on a Monday, ${grid.length} days`);
ok(monthDays("2027-02-10").length === 28 && monthDays("2026-02-10").length === 35, "a month takes the rows it needs");
ok(/^\d{4}-\d{2}-\d{2}$/.test(todayISO()), "today as a date string");

// a weekly program: Mon Push, Wed Pull, Fri Legs
const weekly = [{ day: "Monday", session: "Push", emphasis: "Chest" }, { day: "Tuesday", session: "Rest", emphasis: "" }, { day: "Wednesday", session: "Pull", emphasis: "" }, { day: "Thursday", session: "Rest", emphasis: "" }, { day: "Friday", session: "Legs", emphasis: "Quads" }, { day: "Saturday", session: "Rest", emphasis: "" }, { day: "Sunday", session: "Rest", emphasis: "" }];
const mk = (n, extra = {}) => ({ id: "m1", name: "Block", weeks: Array.from({ length: n }, (_, i) => ({ week: i + 1, sessions: ["Push", "Pull", "Legs"].map((name) => ({ name, items: [] })) })), ...extra });
const m7 = mk(3);
ok(plannedDate(m7, 1, "Push", weekly, "2026-12-07") === "2026-12-07" && plannedDate(m7, 1, "Legs", weekly, "2026-12-07") === "2026-12-11" && plannedDate(m7, 2, "Pull", weekly, "2026-12-07") === "2026-12-16", "weekly program on a Monday start");
ok(plannedDate(m7, 1, "Push", weekly, "2026-12-09") === "2026-12-14" && plannedDate(m7, 1, "Pull", weekly, "2026-12-09") === "2026-12-09", "a Wednesday start puts Monday's session on the Monday inside that week's seven days");
ok(plannedDate(m7, 1, "Nope", weekly, "2026-12-07") === null && plannedDate({ ...m7, flexible: true }, 1, "Push", weekly, "2026-12-07") === null, "no row or no fixed days means no date");
const lower = [{ day: "Monday", session: "Legs 1", emphasis: "" }];
ok(plannedDate(m7, 1, "Lower 1", lower, "2026-12-07") === "2026-12-07", "Lower 1 uses the Legs 1 row");

// an 8 day rolling split: Push, Pull, Legs, Rest, Push, Pull, Legs, Rest
const names8 = ["Push", "Pull", "Legs", "Rest", "Push", "Pull", "Legs", "Rest"];
const eight = names8.map((s, i) => ({ day: `Day ${i + 1}`, session: s === "Rest" ? "Rest" : s === "Push" && i === 4 ? "Push 2" : s === "Pull" && i === 5 ? "Pull 2" : s === "Legs" && i === 6 ? "Legs 2" : s, emphasis: "" }));
const m8 = { id: "m2", name: "Eight", cycle: 8, weeks: Array.from({ length: 3 }, (_, i) => ({ week: i + 1, sessions: ["Push", "Pull", "Legs", "Push 2", "Pull 2", "Legs 2"].map((name) => ({ name, items: [] })) })) };
ok(cycleOf(m8) === 8 && cycleOf(m7) === 7 && cycleOf({ cycle: 30 }) === 14, "cycle length");
ok(plannedDate(m8, 1, "Push", eight, "2026-12-07") === "2026-12-07" && plannedDate(m8, 1, "Legs 2", eight, "2026-12-07") === "2026-12-13", "8 day week 1");
ok(plannedDate(m8, 2, "Push", eight, "2026-12-07") === "2026-12-15" && dow(plannedDate(m8, 2, "Push", eight, "2026-12-07")) === 1, "week 2 starts the day after day 8, so Push drifts from Monday to Tuesday");
ok(plannedDate(m8, 3, "Push", eight, "2026-12-07") === "2026-12-23" && dow("2026-12-23") === 2, "and to Wednesday in week 3");
const all8 = [1, 2, 3].flatMap((w) => m8.weeks[0].sessions.map((s) => plannedDate(m8, w, s.name, eight, "2026-12-07")));
ok(new Set(all8).size === all8.length, "no two workouts of an 8 day program share a date");

// anchor
ok(JSON.stringify(anchorOf({ ...m7, start: "2026-12-07" }, null, true, "2026-12-09", 1)) === '{"date":"2026-12-07","set":true}', "the program's start wins");
ok(anchorOf(m7, "2026-11-30", true, "2026-12-09", 2).date === "2026-11-30" && anchorOf(m7, "2026-11-30", false, "2026-12-09", 2).set === false, "settings start counts for the active block only");
ok(JSON.stringify(anchorOf(m7, null, true, "2026-12-09", 3)) === '{"date":"2026-11-23","set":false}', "a guess puts today in the current week, week 3");
ok(anchorOf(m8, null, true, "2026-12-09", 2).date === "2026-12-01", "a rolling guess counts back whole cycles from today");

// entries
const sess = (o) => ({ athleteId: "me", meso: "m1", week: 1, date: null, status: "done", exercises: [], ...o });
const base = { meso: m7, sessions: [], split: weekly, start: "2026-12-07", schedule: EMPTY, today: "2026-12-09" };
let p = planned(base);
ok(p.placed.length === 9 && p.loose.length === 0, "3 weeks of 3 sessions, all placed");
ok(p.placed.find((e) => e.key === "m1w1-Push").state === "missed" && p.placed.find((e) => e.key === "m1w1-Pull").state === "planned", "a planned day before today is missed, today and later are planned");
ok(p.placed.find((e) => e.key === "m1w1-Push").detail === "Week 1 of 3. Chest", "detail names the week and focus");
ok(planned({ ...base, sessions: [sess({ id: "m1w1-Push", name: "Push", date: "2026-12-08" })] }).placed.length === 8, "a started session leaves the plan");
ok(planned({ ...base, sessions: [sess({ id: "m1w1-x1", name: "Hotel", extra: true, replaces: "Pull", status: "done", date: "2026-12-09" })] }).placed.length === 8, "a session that replaces a planned one removes it");
ok(planned({ ...base, start: null }).loose.length === 9 && planned({ ...base, start: null }).placed.length === 0, "without a start date nothing is placed");
ok(planned({ ...base, meso: { ...m7, flexible: true } }).loose.length === 9, "a program with no fixed days places nothing");

// logged sessions in range
const range = entriesBetween({ ...base, sessions: [sess({ id: "s1", name: "Push", date: "2026-12-02" }), sess({ id: "s2", name: "Run", date: "2026-12-09", status: "active", extra: true, week: 2 }), sess({ id: "s3", name: "Old", date: "2026-10-01" }), sess({ id: "s4", name: "NoDate" })] }, "2026-12-01", "2026-12-13");
ok(range.some((e) => e.key === "s1" && e.state === "done") && range.some((e) => e.key === "s2" && e.state === "active" && e.extra), "logged and active sessions appear on their date");
ok(!range.some((e) => e.key === "s3" || e.key === "s4"), "sessions outside the range or with no date do not");
ok(range.every((e, i) => i === 0 || range[i - 1].date <= e.date), "entries come sorted by date");

// moving
let sch = place(EMPTY, p.placed.find((e) => e.key === "m1w1-Pull"), { d: "2026-12-10" });
ok(sch.at["m1w1-Pull"].d === "2026-12-10", "moving a workout stores the new date");
p = planned({ ...base, schedule: sch });
ok(p.placed.find((e) => e.key === "m1w1-Pull").moved === true && p.placed.find((e) => e.key === "m1w1-Pull").date === "2026-12-10", "a moved workout is marked");
const back = place(sch, p.placed.find((e) => e.key === "m1w1-Pull"), { d: "2026-12-09" });
ok(!("m1w1-Pull" in back.at), "moving it back to its own day removes the override");
const timed = place(sch, p.placed.find((e) => e.key === "m1w1-Pull"), { t: "18:30" });
ok(timed.at["m1w1-Pull"].t === "18:30" && timed.at["m1w1-Pull"].d === "2026-12-10", "a time keeps the date");
ok(!("t" in place(timed, planned({ ...base, schedule: timed }).placed.find((e) => e.key === "m1w1-Pull"), { t: null }).at["m1w1-Pull"]), "a time can be cleared");
ok(!("m1w1-Pull" in remove(sch, p.placed.find((e) => e.key === "m1w1-Pull")).at), "taking it off the calendar puts it back where the plan has it");

// shifting the rest of the plan
const sh = shiftLater({ ...base, schedule: EMPTY }, "2026-12-09", 1);
const q = planned({ ...base, schedule: sh }).placed;
ok(q.find((e) => e.key === "m1w1-Pull").date === "2026-12-10" && q.find((e) => e.key === "m1w1-Legs").date === "2026-12-12" && q.find((e) => e.key === "m1w1-Push").date === "2026-12-07", "everything from the day on moves a day, earlier days stay");
ok(q.find((e) => e.key === "m1w3-Legs").date === addDays(plannedDate(m7, 3, "Legs", weekly, "2026-12-07"), 1), "later weeks move too");
const undone = shiftLater({ ...base, schedule: sh }, "2026-12-10", -1);
ok(Object.keys(undone.at).length === 0, "shifting back by the same days leaves no overrides");

// added workouts
let a = addWorkout(EMPTY, "x1", "2026-12-12", "  Run  ");
ok(a.added.length === 1 && a.added[0].name === "Run", "an added workout is stored with a trimmed name");
const pa = planned({ ...base, schedule: a }).placed.find((e) => e.addedId === "x1");
ok(pa && pa.date === "2026-12-12" && pa.state === "planned", "and appears on its day");
ok(place(a, pa, { d: "2026-12-14", t: "07:00" }).added[0].d === "2026-12-14" && place(a, pa, { d: "2026-12-14", t: "07:00" }).added[0].t === "07:00", "it can be moved and given a time");
ok(remove(a, pa).added.length === 0, "and deleted");
ok(shiftLater({ ...base, schedule: a }, "2026-12-12", 2).added[0].d === "2026-12-14", "a shift moves added workouts too");
ok(putPlanned(EMPTY, "m1w2-Push", "2026-12-20").at["m1w2-Push"].d === "2026-12-20", "a session with no day can be put on one");

// clean schedule
const dirty = cleanSchedule({ at: { a: { d: "2026-12-01", t: "7:00" }, b: { d: "nope" } }, added: [{ id: "1", d: "2026-12-02", name: "Run" }, { id: 2, d: "2026-12-02", name: "x" }, { id: "3", d: "bad", name: "y" }], t: "18:00", mins: 5 });
ok(Object.keys(dirty.at).join() === "a" && !("t" in dirty.at.a) && dirty.added.length === 1 && dirty.t === "18:00" && !("mins" in dirty), "a stored schedule is cleaned");
ok(JSON.stringify(cleanSchedule(null)) === '{"at":{},"added":[]}' && cleanSchedule("x").added.length === 0, "garbage becomes an empty schedule");

// converting a layout
const w2r = convertLayout(weekly, 8);
ok(w2r.length === 8 && w2r[0].day === "Day 1" && w2r[0].session === "Push" && w2r[4].session === "Legs" && w2r[7].session === "Rest" && w2r[0].emphasis === "Chest", "weekly to 8 days keeps the order and adds a rest day");
const r2w = convertLayout(w2r, null);
ok(r2w.length === 7 && r2w[0].day === "Monday" && r2w[4].session === "Legs", "8 days back to weekly drops the trailing rest day");
const r5 = convertLayout(eight, 5);
ok(r5.length === 5 && ["Push", "Pull", "Legs", "Push 2", "Pull 2", "Legs 2"].filter((n) => r5.some((r) => r.session === n)).length === 5, "a week too short for every session keeps the first five");
const r6 = convertLayout(eight, 6);
ok(r6.length === 6 && r6.filter((r) => r.session !== "Rest").length === 6, "six sessions fill a 6 day week");
ok(convertLayout([], 9).length === 9 && convertLayout([], 9).every((r) => r.session === "Rest"), "an empty layout becomes rest days");
ok(convertLayout(convertLayout(weekly, 9), 9).map((r) => r.session).join() === convertLayout(weekly, 9).map((r) => r.session).join(), "converting to the same length changes nothing");

// files
const s1 = span("2026-12-10", "18:00", 75);
ok(s1.start === "20261210T180000" && s1.end === "20261210T191500" && !s1.allDay, "timed span");
ok(span("2026-12-10", "23:30", 90).end === "20261211T010000", "a late workout ends the next day");
ok(span("2026-12-10", undefined, 75).allDay && span("2026-12-10", undefined, 75).end === "20261211", "no time means all day");
const url = new URL(googleLink({ name: "Upper 1", date: "2026-12-10", detail: "Week 1 of 5" }, { time: "18:00", mins: 60 }));
ok(url.hostname === "calendar.google.com" && url.searchParams.get("text") === "Upper 1" && url.searchParams.get("dates") === "20261210T180000/20261210T190000" && url.searchParams.get("action") === "TEMPLATE", "Google link");
const file = ics([{ key: "m1w1-Push", date: "2026-12-10", name: "Push, heavy; day", state: "planned", detail: "Week 1" }], { name: "Ledger", mins: 60, now: new Date("2026-12-08T10:00:00Z") });
ok(file.startsWith("BEGIN:VCALENDAR\r\n") && file.endsWith("END:VCALENDAR\r\n") && file.includes("DTSTART;VALUE=DATE:20261210") && file.includes("SUMMARY:Push\\, heavy\\; day") && file.includes("DTSTAMP:20261208T100000Z") && file.includes("UID:m1w1-Push@ledger"), "calendar file");
ok(file.split("\r\n").every((l) => new TextEncoder().encode(l).length <= 75), "no line is longer than 75 bytes");
const long = fold("SUMMARY:" + "Άσκηση ".repeat(30));
ok(long.length > 2 && long.every((l) => new TextEncoder().encode(l).length <= 75) && long.slice(1).every((l) => l.startsWith(" ")) && long.join("").replace(/ /g, "") === ("SUMMARY:" + "Άσκηση ".repeat(30)).replace(/ /g, ""), "folding keeps Greek letters whole");

// two sessions on one day: lifting and cardio, or strength and mobility
const WK = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const dbl = WK.flatMap((d, i) => (i === 0 ? [{ day: d, session: "Push", emphasis: "" }, { day: d, session: "Cardio", emphasis: "zone 2" }] : i === 2 ? [{ day: d, session: "Pull", emphasis: "" }] : [{ day: d, session: "Rest", emphasis: "" }]));
const md = { id: "m", name: "x", weeks: [] };
ok(plannedDate(md, 1, "Push", dbl, "2026-12-07") === "2026-12-07" && plannedDate(md, 1, "Cardio", dbl, "2026-12-07") === "2026-12-07", "two sessions can share a weekday");
const to8 = convertLayout(dbl, 8);
ok(to8.length === 9 && to8[0].day === "Day 1" && to8[1].day === "Day 1" && to8[1].session === "Cardio" && to8[2].day === "Day 2", "a longer week keeps both sessions on Day 1");
const wk7 = convertLayout(to8, null);
ok(wk7.length === 8 && wk7.filter((r) => r.day === "Monday").map((r) => r.session).join() === "Push,Cardio", "and converting back to a calendar week keeps them together");
const tight = convertLayout(dbl, 3);
ok(tight.map((r) => r.session).filter((x) => x !== "Rest").join() === "Push,Cardio,Pull" && tight.filter((r) => r.day === "Day 1").length === 2, "a shorter week keeps a day's sessions together when it spreads them");
const md2 = { id: "m", name: "x", weeks: [{ week: 1, sessions: [{ name: "Push", items: [] }, { name: "Cardio", items: [] }, { name: "Pull", items: [] }] }] };
const pl = planned({ meso: md2, sessions: [], split: dbl, start: "2026-12-07", schedule: { at: {}, added: [] }, today: "2026-12-01" });
ok(pl.placed.filter((e) => e.date === "2026-12-07").map((e) => e.name).sort().join() === "Cardio,Push" && pl.placed.length === 3, "the planner puts both on the same date");

console.log(fails ? `${fails} failed` : "all passed");
process.exit(fails ? 1 : 0);

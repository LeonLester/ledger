import { liveNotice, liveSession, noticeKey, LIVE_MAX_MS } from "../src/lib/liveNotice.ts";
let bad = 0;
const ok = (c, m) => { console.log(`${c ? "ok  " : "FAIL"} ${m}`); if (!c) bad++; };
const set = (done) => ({ weight: 100, reps: null, myo: [], done });
const ex = (exercise, ...done) => ({ letter: "A", exercise, unit: "kg", rir: 2, note: null, sets: done.map(set) });
const sess = (id, started, exercises, extra = {}) => ({ id, athleteId: "u", meso: "m", week: 1, name: id, date: null, status: "active", exercises, started, ...extra });
const now = 1_000_000_000;

const a = sess("Push", now - 600_000, [ex("Bench press", true, true, false), ex("Dips", false, false)]);
const n = liveNotice(a, null, now);
ok(n.text === "Bench press, set 3 of 3" && n.detail === "2 of 5 sets" && n.start === a.started && n.restUntil === 0, "points at the first set not done and counts progress");
ok(n.next === "Next: Bench press, set 3 of 3", "next line carries the same set");

const r = liveNotice(a, { until: now + 90_000 }, now);
ok(r.restUntil === now + 90_000, "a running rest is passed on");
ok(liveNotice(a, { until: now - 1 }, now).restUntil === 0, "a rest that has ended is not a rest");

const full = sess("Done", now - 1, [ex("Squat", true, true)]);
ok(liveNotice(full, null, now).text.startsWith("All sets done") && liveNotice(full, null, now).next === "That was the last set", "all sets done says so");
ok(liveNotice(null, null, now) === null, "no session and no rest: nothing to show");
ok(liveNotice(null, { until: now + 5000 }, now)?.title === "Rest", "a rest with no session still shows");

ok(noticeKey(n) === noticeKey({ ...n }) && noticeKey(n) !== noticeKey(r) && noticeKey(null) === "", "key changes with the facts only");

const t = sess("Cardio", now - 1000, [], { kind: "timed", blocks: [{ id: "1", name: "Bike", prep: 5, work: 600, rest: 0, rounds: 1, result: { sec: 600, rounds: 1, at: 1 } }, { id: "2", name: "Row", prep: 5, work: 600, rest: 0, rounds: 1 }] });
const tn = liveNotice(t, null, now);
ok(tn.text === "Block 2 of 2, Row" && tn.detail === "1 of 2 blocks" && tn.restUntil === 0, "a timed session shows its block");

const closed = sess("Left", now - 1000, [ex("Row", true, false)]);
const untouched = sess("Idle", now - 500, [ex("Curl", false)]);
ok(liveSession([closed, untouched], null, now)?.id === "Left", "a session left open in the background counts when a set is done");
ok(liveSession([untouched], null, now) === null, "one that was never touched does not");
ok(liveSession([untouched, closed], "Idle", now)?.id === "Idle", "the open session wins");
ok(liveSession([{ ...closed, status: "done" }], "Left", now) === null, "a finished session is gone");
ok(liveSession([{ ...closed, started: now - LIVE_MAX_MS - 1 }], null, now) === null, "a forgotten session times out");
ok(liveSession([closed, { ...closed, id: "Newer", started: now - 10 }], null, now)?.id === "Newer", "the latest started wins among closed ones");
if (bad) { console.log(`${bad} failed`); process.exit(1); }

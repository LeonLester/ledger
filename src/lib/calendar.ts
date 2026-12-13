import type { Meso, Session } from "../types";

/**
 * The plan on a calendar. Pure functions only, so the same code runs in the app and in the worker that serves the calendar feed.
 *
 * Dates are "YYYY-MM-DD" strings and every sum is done on whole days in UTC, so a clock change never moves a workout.
 * A program week is `cycle` days long: 7 for the usual Monday to Sunday week, or any other length for a rolling split
 * (an 8 day split has 8 rows, Day 1 to Day 8, and the next week starts the day after Day 8).
 */

export interface SplitRow { day: string; session: string; emphasis: string }

export const WEEK = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const REST = "Rest";

/* ---- dates ---- */
const MS = 864e5;
const pad = (n: number) => String(n).padStart(2, "0");
const dayNo = (s: string) => { const [y, m, d] = s.split("-").map(Number); return Date.UTC(y, m - 1, d) / MS; };
const dayStr = (n: number) => new Date(n * MS).toISOString().slice(0, 10);
export const isDate = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && dayStr(dayNo(s)) === s;
export const addDays = (s: string, n: number) => dayStr(dayNo(s) + n);
export const diffDays = (a: string, b: string) => dayNo(a) - dayNo(b);
/** 0 for Monday to 6 for Sunday */
export const dow = (s: string) => (new Date(dayNo(s) * MS).getUTCDay() + 6) % 7;
export const monday = (s: string) => addDays(s, -dow(s));
export const todayISO = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const isTime = (s: unknown): s is string => typeof s === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
/** the first day of the month that holds `s` */
export const monthStart = (s: string) => `${s.slice(0, 7)}-01`;
export const addMonths = (s: string, n: number) => { const [y, m] = s.split("-").map(Number); const t = y * 12 + (m - 1) + n; return `${Math.floor(t / 12)}-${pad((t % 12) + 1)}-01`; };
/** the days a month grid shows: whole weeks, Monday first, from the week of the 1st to the week of the last day */
export function monthDays(s: string): string[] {
  const first = monthStart(s), last = addDays(addMonths(first, 1), -1);
  const from = monday(first), to = addDays(monday(last), 6);
  return Array.from({ length: diffDays(to, from) + 1 }, (_, i) => addDays(from, i));
}
export const weekDays = (s: string) => Array.from({ length: 7 }, (_, i) => addDays(monday(s), i));

/* ---- what the lifter put on the calendar ---- */
export interface Placed { d: string; t?: string }
export interface Added { id: string; d: string; name: string; t?: string }
/**
 * `at` moves a planned session (id `m3w2-Upper 1`) to a date of the lifter's choice. `added` holds workouts that are not in the plan.
 * `t` is the usual start time, blank for an all day entry, and `mins` how long a workout is in the calendar.
 */
export interface Schedule { at: Record<string, Placed>; added: Added[]; t?: string; mins?: number }
export const EMPTY: Schedule = { at: {}, added: [] };

/** Reads a stored schedule and drops anything that is not valid, so a bad row can never break the calendar. */
export function cleanSchedule(raw: unknown): Schedule {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<Schedule>;
  const at: Schedule["at"] = {};
  if (r.at && typeof r.at === "object") for (const [k, v] of Object.entries(r.at)) if (v && isDate(v.d)) at[k] = isTime(v.t) ? { d: v.d, t: v.t } : { d: v.d };
  const added = Array.isArray(r.added) ? r.added.filter((a) => a && typeof a.id === "string" && typeof a.name === "string" && isDate(a.d)).map((a) => ({ id: a.id, d: a.d, name: a.name.slice(0, 60), ...(isTime(a.t) ? { t: a.t } : {}) })) : [];
  const mins = typeof r.mins === "number" && r.mins >= 15 && r.mins <= 480 ? Math.round(r.mins) : undefined;
  return { at, added, ...(isTime(r.t) ? { t: r.t } : {}), ...(mins ? { mins } : {}) };
}

/* ---- the layout of a program week ---- */
/** days in one program week */
export const cycleOf = (m: Pick<Meso, "cycle">) => (m.cycle && m.cycle >= 2 ? Math.min(14, Math.round(m.cycle)) : 7);
/** a rolling split has its own week length and rows named Day 1, Day 2 ... instead of weekdays */
export const isRolling = (m: Pick<Meso, "cycle">) => !!m.cycle && m.cycle >= 2;
export const cycleDays = (n: number) => Array.from({ length: n }, (_, i) => `Day ${i + 1}`);
/** the names of the layout rows */
export const layoutDays = (cycle: number | null | undefined) => (cycle ? cycleDays(cycle) : WEEK);

const alias = (n: string) => n.replace(/^Lower (\d)$/, "Legs $1");
const rowOf = (split: SplitRow[], name: string) => { const a = alias(name); return split.findIndex((r) => r.session === name || r.session === a); };
const dayIndex = (r: SplitRow, i: number) => { const m = /^Day (\d+)$/.exec(r.day); return m ? Number(m[1]) - 1 : i; };

/**
 * The date a planned session falls on, from the date week 1 starts and the layout of its week.
 * A week is the `cycle` days from its first day. In a weekly program a session sits on the first matching weekday in that stretch,
 * in a rolling one on the day with its number. Null when the session has no day in the layout, or the program has no fixed days.
 */
export function plannedDate(m: Meso, week: number, name: string, split: SplitRow[], start: string): string | null {
  if (m.flexible) return null;
  const i = rowOf(split, name);
  if (i < 0) return null;
  const n = cycleOf(m);
  const block = addDays(start, (week - 1) * n);
  if (isRolling(m)) { const k = dayIndex(split[i], i); return k >= 0 && k < n ? addDays(block, k) : null; }
  const want = WEEK.indexOf(split[i].day);
  return want < 0 ? null : addDays(block, (want - dow(block) + 7) % 7);
}

/**
 * The date week 1 starts. The program's own date wins, then the start date in settings for the active block.
 * With neither, a guess that puts today inside the current week: `set` is false so the screen can ask the lifter to confirm it.
 */
export function anchorOf(m: Meso, mesoStart: string | null, active: boolean, today: string, week: number): { date: string; set: boolean } {
  if (isDate(m.start)) return { date: m.start, set: true };
  if (active && isDate(mesoStart)) return { date: mesoStart, set: true };
  const n = cycleOf(m);
  return { date: addDays(isRolling(m) ? today : monday(today), -(Math.max(1, week) - 1) * n), set: false };
}

/* ---- entries ---- */
export type EntryState = "done" | "active" | "planned" | "missed";
export interface Entry {
  key: string; date: string; name: string; state: EntryState;
  /** the logged session */ sessionId?: string; /** the planned session this stands for */ planId?: string; /** a workout the lifter added */ addedId?: string;
  week?: number; /** where the plan puts it, before any move */ home?: string; /** it was moved */ moved?: boolean;
  /** start time the lifter chose for this workout */ time?: string; detail?: string; extra?: boolean; timed?: boolean;
}
export interface CalInput { meso: Meso | undefined; sessions: Session[]; split: SplitRow[]; /** the date week 1 starts, or null when unknown */ start: string | null; schedule: Schedule; today: string }
export interface Loose { planId: string; name: string; week: number }

/** Planned and added workouts that are not logged yet, with a date, plus the planned ones that have no date. */
export function planned(inp: CalInput): { placed: Entry[]; loose: Loose[] } {
  const { meso: m, sessions, schedule, today } = inp;
  const placed: Entry[] = [], loose: Loose[] = [];
  if (m) {
    const have = new Set(sessions.map((s) => s.id));
    const replaced = new Set(sessions.filter((s) => s.extra && s.meso === m.id && s.replaces).map((s) => `${s.week}|${s.replaces}`));
    for (const w of m.weeks) {
      const rows = w.split ?? inp.split;
      for (const s of w.sessions) {
        const planId = `${m.id}w${w.week}-${s.name}`;
        if (have.has(planId) || replaced.has(`${w.week}|${s.name}`)) continue;
        const home = inp.start ? plannedDate(m, w.week, s.name, rows, inp.start) : null;
        const to = schedule.at[planId];
        const date = to?.d ?? home;
        if (!date) { loose.push({ planId, name: s.name, week: w.week }); continue; }
        const row = rows[rowOf(rows, s.name)];
        const detail = [`Week ${w.week} of ${m.weeks.length}`, row?.emphasis].filter(Boolean).join(". ");
        placed.push({ key: planId, planId, date, name: s.name, week: w.week, state: date < today ? "missed" : "planned", ...(home ? { home } : {}), ...(to && to.d !== home ? { moved: true } : {}), ...(to?.t ? { time: to.t } : {}), detail });
      }
    }
  }
  for (const a of schedule.added) placed.push({ key: `a:${a.id}`, addedId: a.id, date: a.d, name: a.name, state: a.d < today ? "missed" : "planned", ...(a.t ? { time: a.t } : {}), detail: "Added by you" });
  return { placed, loose };
}

const rank = (e: Entry) => (e.state === "done" ? 0 : e.state === "active" ? 1 : 2);
const order = (a: Entry, b: Entry) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.time ?? "99") < (b.time ?? "99") ? -1 : (a.time ?? "99") > (b.time ?? "99") ? 1 : rank(a) - rank(b) || a.name.localeCompare(b.name));

/** Everything on the calendar from one date to another, both included: logged sessions and the planned ones still to do. */
export function entriesBetween(inp: CalInput, from: string, to: string): Entry[] {
  const out: Entry[] = [];
  for (const s of inp.sessions) {
    if (!isDate(s.date) || s.date < from || s.date > to) continue;
    out.push({ key: s.id, sessionId: s.id, date: s.date, name: s.name, state: s.status === "done" ? "done" : "active", ...(s.extra ? { extra: true } : {}), ...(s.kind === "timed" ? { timed: true } : {}), week: s.week });
  }
  for (const e of planned(inp).placed) if (e.date >= from && e.date <= to) out.push(e);
  return out.sort(order);
}
export function byDate(list: Entry[]): Map<string, Entry[]> {
  const out = new Map<string, Entry[]>();
  for (const e of list) { const a = out.get(e.date); if (a) a.push(e); else out.set(e.date, [e]); }
  return out;
}

/* ---- changing the schedule ---- */
const withTime = <T extends object>(o: T, t: string | undefined) => (t ? { ...o, t } : o);

/** Moves a workout to another date, or sets its start time. `t: null` clears the time. Moving it back to its planned day removes the move. */
export function place(sch: Schedule, e: Entry, patch: { d?: string; t?: string | null }): Schedule {
  const d = patch.d ?? e.date;
  const t = patch.t === undefined ? e.time : patch.t ?? undefined;
  if (e.addedId) return { ...sch, added: sch.added.map((a) => (a.id === e.addedId ? withTime({ id: a.id, d, name: a.name }, t) as Added : a)) };
  if (!e.planId) return sch;
  const at = { ...sch.at };
  if (d === e.home && !t) delete at[e.planId]; else at[e.planId] = withTime({ d }, t);
  return { ...sch, at };
}
/** Puts a planned session that has no date on a day. */
export const putPlanned = (sch: Schedule, planId: string, d: string): Schedule => ({ ...sch, at: { ...sch.at, [planId]: { d } } });
/** Takes a workout off the calendar: a planned one goes back to its own day, an added one is deleted. */
export function remove(sch: Schedule, e: Entry): Schedule {
  if (e.addedId) return { ...sch, added: sch.added.filter((a) => a.id !== e.addedId) };
  if (!e.planId) return sch;
  const at = { ...sch.at }; delete at[e.planId];
  return { ...sch, at };
}
export const addWorkout = (sch: Schedule, id: string, d: string, name: string): Schedule => ({ ...sch, added: [...sch.added, { id, d, name: name.trim().slice(0, 60) || "Workout" }] });
/** Moves every workout not logged yet that falls on or after a date by a number of days. This is how a missed day pushes an 8 day cycle back. */
export function shiftLater(inp: CalInput, from: string, days: number): Schedule {
  let sch = inp.schedule;
  for (const e of planned(inp).placed) if (e.date >= from) sch = place(sch, e, { d: addDays(e.date, days) });
  return sch;
}

/* ---- changing the layout ---- */
const spread = (k: number, n: number) => Array.from({ length: k }, (_, i) => Math.floor((i * n) / k));
/**
 * Rewrites a layout for another week length: `to` is a number of days, or null for the Monday to Sunday week.
 * The order of the days is kept, and so are the sessions that share a day. A longer week gets rest days at the end. A shorter one
 * drops trailing rest days, and when the sessions still do not fit, spreads the days evenly.
 */
export function convertLayout(rows: SplitRow[], to: number | null): SplitRow[] {
  const n = to ?? 7;
  const weekly = rows.length > 0 && rows.every((r) => WEEK.includes(r.day));
  const blank = (): SplitRow[] => [{ day: "", session: REST, emphasis: "" }];
  const isRest = (g: SplitRow[]) => g.every((r) => r.session === REST);
  // one slot per day, and a slot holds every session done that day. A weekly layout may list only some weekdays: the others are rest days
  let seq: SplitRow[][];
  if (weekly) seq = WEEK.map((d) => { const g = rows.filter((r) => r.day === d); return g.length ? g : [{ day: d, session: REST, emphasis: "" }]; });
  else {
    const by = new Map<number, SplitRow[]>();
    rows.forEach((r, i) => { const k = dayIndex(r, i); by.set(k, [...(by.get(k) ?? []), r]); });
    seq = [...by.entries()].sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  }
  let kept: SplitRow[][];
  if (seq.length <= n) kept = [...seq, ...Array.from({ length: n - seq.length }, blank)];
  else if (seq.slice(n).every(isRest)) kept = seq.slice(0, n);
  else {
    const work = seq.filter((g) => !isRest(g));
    kept = Array.from({ length: n }, blank);
    if (work.length <= n) spread(work.length, n).forEach((p, i) => { kept[p] = work[i]; }); else work.slice(0, n).forEach((g, i) => { kept[i] = g; });
  }
  const names = layoutDays(to);
  return kept.flatMap((g, i) => g.map((r) => ({ ...r, day: names[i] })));
}

/* ---- calendar files ---- */
const compact = (d: string) => d.replace(/-/g, "");
/** the day and time a workout starts and ends. An entry with no time is an all day entry that ends the next day. */
export function span(date: string, time: string | undefined, mins: number): { start: string; end: string; allDay: boolean } {
  if (!isTime(time)) return { start: compact(date), end: compact(addDays(date, 1)), allDay: true };
  const total = Number(time.slice(0, 2)) * 60 + Number(time.slice(3)) + mins;
  const endDay = addDays(date, Math.floor(total / 1440)), r = total % 1440;
  return { start: `${compact(date)}T${time.replace(":", "")}00`, end: `${compact(endDay)}T${pad(Math.floor(r / 60))}${pad(r % 60)}00`, allDay: false };
}
/** A link that opens Google Calendar with the workout filled in, ready to save. It needs no sign in on our side. */
export function googleLink(e: Pick<Entry, "name" | "date" | "time" | "detail">, o: { time?: string; mins: number; link?: string }): string {
  const s = span(e.date, e.time ?? o.time, o.mins);
  const q = new URLSearchParams({ action: "TEMPLATE", text: e.name, dates: `${s.start}/${s.end}`, details: [e.detail, o.link].filter(Boolean).join("\n") });
  return `https://calendar.google.com/calendar/render?${q}`;
}

export const esc = (t: string) => t.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const octets = (ch: string) => { const c = ch.codePointAt(0)!; return c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4; };
/** RFC 5545 asks for lines of at most 75 bytes, longer ones continue on the next line after a space. Never splits a character. */
export function fold(line: string): string[] {
  const out: string[] = []; let cur = "", bytes = 0;
  for (const ch of line) {
    const b = octets(ch), limit = out.length === 0 ? 75 : 74;
    if (bytes + b > limit) { out.push(cur); cur = ""; bytes = 0; }
    cur += ch; bytes += b;
  }
  out.push(cur);
  return out.map((l, i) => (i ? ` ${l}` : l));
}
const stamp = (d: Date) => `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;

/** A calendar file with one event per workout. Times have no zone, so they are the same clock time wherever the calendar is read. */
export function ics(list: Entry[], o: { name: string; time?: string; mins: number; link?: string; now?: Date; /** finished event lines to add, such as reminders */ extra?: string[] }): string {
  const L: string[] = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Ledger//Workouts//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", `X-WR-CALNAME:${esc(o.name)}`, "REFRESH-INTERVAL;VALUE=DURATION:PT6H", "X-PUBLISHED-TTL:PT6H"];
  for (const e of list) {
    const s = span(e.date, e.time ?? o.time, o.mins);
    L.push("BEGIN:VEVENT", `UID:${e.key.replace(/[^\w:.-]/g, "_")}@ledger`, `DTSTAMP:${stamp(o.now ?? new Date())}`,
      s.allDay ? `DTSTART;VALUE=DATE:${s.start}` : `DTSTART:${s.start}`, s.allDay ? `DTEND;VALUE=DATE:${s.end}` : `DTEND:${s.end}`,
      `SUMMARY:${esc(e.name)}`, `DESCRIPTION:${esc([e.detail, o.link].filter(Boolean).join("\n"))}`, "TRANSP:TRANSPARENT", "END:VEVENT");
  }
  L.push(...(o.extra ?? []), "END:VCALENDAR");
  return L.flatMap(fold).join("\r\n") + "\r\n";
}

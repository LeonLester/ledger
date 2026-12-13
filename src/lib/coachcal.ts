import { addDays, esc, ics, isDate, span } from "./calendar";

const p2 = (n: number) => String(n).padStart(2, "0");
import { reminderEvents, validTime, type Reminder } from "./reminders";

/** A dated entry a coach puts on a client's calendar. Times are the client's own clock. */
export interface CoachEvent { id: string; title: string; body: string | null; link: string | null; /** YYYY-MM-DD */ date: string; /** HH:MM, empty for an all day entry */ time: string; mins: number; /** how many times it happens in all, 1 = once */ count: number; /** what the gap between two times is counted in; weeks when missing */ unit?: RepeatUnit; /** the gap: every 2 weeks is unit week, every 2 */ every?: number; created: number }
export type RepeatUnit = "day" | "week" | "month";
export const UNITS: RepeatUnit[] = ["day", "week", "month"];
/** The most times an entry can repeat, by unit. */
export const MAX_TIMES: Record<RepeatUnit, number> = { day: 365, week: 52, month: 24 };

export const MAX_WEEKS = 52;
export const DURATIONS = [5, 10, 15, 30, 45, 60, 90];
/** One tap titles for the coach. */
export const QUICK_TITLES = ["Weekly check-in", "Send your form videos", "Review your form videos", "Progress photos and weigh-in", "Call with coach"];

export const cleanUnit = (u: unknown): RepeatUnit => (UNITS as unknown[]).includes(u) ? (u as RepeatUnit) : "week";
/** Clean a gap into 1 to 12. */
export const cleanEvery = (n: unknown) => { const c = Math.round(Number(n)); return Number.isFinite(c) ? Math.min(12, Math.max(1, c)) : 1; };

/** A date moved on by whole units. A month keeps the day of the month, or the last day of a shorter month. */
export function shiftDate(date: string, unit: RepeatUnit, n: number): string {
  if (unit === "day") return addDays(date, n);
  if (unit === "week") return addDays(date, 7 * n);
  const [y, m, d] = date.split("-").map(Number), t = y * 12 + (m - 1) + n, ty = Math.floor(t / 12), tm = (t % 12) + 1;
  const last = new Date(Date.UTC(ty, tm, 0)).getUTCDate();
  return `${ty}-${p2(tm)}-${p2(Math.min(d, last))}`;
}

/** The last day an entry lands on. */
export const lastDate = (e: Pick<CoachEvent, "date" | "count" | "unit" | "every">) => shiftDate(e.date, cleanUnit(e.unit), cleanEvery(e.every) * (Math.max(1, e.count) - 1));
/** Clean a count a coach typed into 1 to the most the unit allows (52 weeks unless a unit is given). */
export const cleanCount = (n: unknown, unit: RepeatUnit = "week") => { const c = Math.round(Number(n)); return Number.isFinite(c) ? Math.min(MAX_TIMES[unit], Math.max(1, c)) : 1; };
/** In words: "once", "every week, 4 times", "every 2 months, 6 times". */
export function repeatText(e: Pick<CoachEvent, "count" | "unit" | "every">): string {
  const n = Math.max(1, e.count);
  if (n < 2) return "once";
  const u = cleanUnit(e.unit), k = cleanEvery(e.every);
  return `every ${k === 1 ? u : `${k} ${u}s`}, ${n} times`;
}
export const cleanMins = (n: unknown) => { const c = Math.round(Number(n)); return Number.isFinite(c) ? Math.min(600, Math.max(5, c)) : 15; };
export const validEventTime = (t: unknown): t is string => t === "" || validTime(t);

const stampOf = (d: Date) => `${d.getUTCFullYear()}${p2(d.getUTCMonth() + 1)}${p2(d.getUTCDate())}T${p2(d.getUTCHours())}${p2(d.getUTCMinutes())}${p2(d.getUTCSeconds())}Z`;

/**
 * Calendar lines for the coach's entries. Each is one event, or one repeating event (daily, weekly or monthly, every so many) when it happens several times.
 * An entry with no time is an all day entry. The alarm fires at the start for timed entries, and at 09:00 the same day for all day ones.
 */
export function coachEventLines(list: CoachEvent[], link?: string, now = new Date()): string[] {
  const out: string[] = [];
  for (const e of list) {
    if (!isDate(e.date) || !e.title) continue;
    const s = span(e.date, e.time || undefined, e.mins || 15);
    out.push("BEGIN:VEVENT", `UID:coachev-${e.id.replace(/[^\w.-]/g, "_")}@ledger`, `DTSTAMP:${stampOf(now)}`,
      s.allDay ? `DTSTART;VALUE=DATE:${s.start}` : `DTSTART:${s.start}`, s.allDay ? `DTEND;VALUE=DATE:${s.end}` : `DTEND:${s.end}`);
    const unit = cleanUnit(e.unit), every = cleanEvery(e.every);
    if (e.count > 1) out.push(`RRULE:FREQ=${unit === "day" ? "DAILY" : unit === "month" ? "MONTHLY" : "WEEKLY"}${every > 1 ? `;INTERVAL=${every}` : ""};COUNT=${cleanCount(e.count, unit)}`);
    out.push(`SUMMARY:${esc(e.title)}`, `DESCRIPTION:${esc([e.body, e.link, link].filter(Boolean).join("\n"))}`, "TRANSP:TRANSPARENT",
      "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(e.title)}`, s.allDay ? "TRIGGER;RELATED=START:PT9H" : "TRIGGER:PT0S", "END:VALARM", "END:VEVENT");
  }
  return out;
}

/** The whole file a client subscribes to: the coach's dated entries and the client's active reminders. Entries that ended more than a week ago are left out. */
export function coachFeed(o: { coachName: string; events: CoachEvent[]; reminders: Reminder[]; today: string; link?: string; now?: Date }): string {
  const now = o.now ?? new Date();
  const live = o.events.filter((e) => lastDate(e) >= addDays(o.today, -7));
  const text = ics([], { name: `Coach ${o.coachName}`.slice(0, 80), mins: 15, link: o.link, now, extra: [...coachEventLines(live, o.link, now), ...reminderEvents(o.reminders, o.today, o.link, now)] });
  return text.replace("PRODID:-//Ledger//Workouts//EN", "PRODID:-//Ledger//Coach//EN");
}

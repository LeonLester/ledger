import { addDays, esc, ics, isDate, span } from "./calendar";
import { reminderEvents, validTime, type Reminder } from "./reminders";

/** A dated entry a coach puts on a client's calendar. Times are the client's own clock. */
export interface CoachEvent { id: string; title: string; body: string | null; link: string | null; /** YYYY-MM-DD */ date: string; /** HH:MM, empty for an all day entry */ time: string; mins: number; /** weeks in a row, 1 = once */ count: number; created: number }

export const MAX_WEEKS = 52;
export const DURATIONS = [5, 10, 15, 30, 45, 60, 90];
/** One tap titles for the coach. */
export const QUICK_TITLES = ["Weekly check-in", "Send your form videos", "Review your form videos", "Progress photos and weigh-in", "Call with coach"];

/** The last day an entry lands on. */
export const lastDate = (e: Pick<CoachEvent, "date" | "count">) => addDays(e.date, 7 * (Math.max(1, e.count) - 1));
/** Clean a count a coach typed into 1 to 52. */
export const cleanCount = (n: unknown) => { const c = Math.round(Number(n)); return Number.isFinite(c) ? Math.min(MAX_WEEKS, Math.max(1, c)) : 1; };
export const cleanMins = (n: unknown) => { const c = Math.round(Number(n)); return Number.isFinite(c) ? Math.min(600, Math.max(5, c)) : 15; };
export const validEventTime = (t: unknown): t is string => t === "" || validTime(t);

const p2 = (n: number) => String(n).padStart(2, "0");
const stampOf = (d: Date) => `${d.getUTCFullYear()}${p2(d.getUTCMonth() + 1)}${p2(d.getUTCDate())}T${p2(d.getUTCHours())}${p2(d.getUTCMinutes())}${p2(d.getUTCSeconds())}Z`;

/**
 * Calendar lines for the coach's entries. Each is one event, or one weekly repeating event when it runs for several weeks.
 * An entry with no time is an all day entry. The alarm fires at the start for timed entries, and at 09:00 the same day for all day ones.
 */
export function coachEventLines(list: CoachEvent[], link?: string, now = new Date()): string[] {
  const out: string[] = [];
  for (const e of list) {
    if (!isDate(e.date) || !e.title) continue;
    const s = span(e.date, e.time || undefined, e.mins || 15);
    out.push("BEGIN:VEVENT", `UID:coachev-${e.id.replace(/[^\w.-]/g, "_")}@ledger`, `DTSTAMP:${stampOf(now)}`,
      s.allDay ? `DTSTART;VALUE=DATE:${s.start}` : `DTSTART:${s.start}`, s.allDay ? `DTEND;VALUE=DATE:${s.end}` : `DTEND:${s.end}`);
    if (e.count > 1) out.push(`RRULE:FREQ=WEEKLY;COUNT=${cleanCount(e.count)}`);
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

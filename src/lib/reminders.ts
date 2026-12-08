import { esc } from "./calendar";

/** A reminder a coach set for a client. Times are the client's own clock. */
export type ReminderKind = "physique" | "nutrition" | "form" | "custom";
export interface Reminder { id: string; kind: ReminderKind; title: string; body: string | null; link: string | null; /** Monday = 0 to Sunday = 6; empty for form reviews */ days: number[]; /** HH:MM */ time: string; active?: boolean; created: number }

export const KINDS: { kind: ReminderKind; label: string }[] = [
  { kind: "physique", label: "Physique update" }, { kind: "nutrition", label: "Nutrition" }, { kind: "form", label: "Form review" }, { kind: "custom", label: "Other" },
];
export const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** One tap setups for the coach. The text is a starting point and can be changed. */
export const PRESETS: { id: string; label: string; kind: ReminderKind; title: string; body: string; days: number[]; time: string }[] = [
  { id: "physique", label: "Weekly physique update", kind: "physique", title: "Physique update", body: "Take your photos and measurements today: same light, same spot, same time of day. Send them to me in the message box.", days: [6], time: "09:00" },
  { id: "nutrition", label: "Weekly nutrition check-in", kind: "nutrition", title: "Nutrition check-in", body: "How did the week of eating go? Send your average calories and protein, your weight trend and anything that was hard.", days: [6], time: "18:00" },
  { id: "form", label: "Form videos before every session", kind: "form", title: "Watch your form videos", body: "Two minutes on the cues before you lift.", days: [], time: "00:00" },
];

export const validTime = (t: unknown): t is string => typeof t === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
export const parseDays = (s: string | null | undefined): number[] => [...new Set((s ?? "").split(",").filter((x) => x !== "").map(Number))].filter((n) => Number.isInteger(n) && n >= 0 && n <= 6).sort();
/** Monday = 0 for a JavaScript Date (Sunday = 0 there). */
const wd = (d: Date) => (d.getDay() + 6) % 7;

/** When a reminder last fired, on this device's clock, or null for one that is not on a schedule or never fired within the last week. */
export function lastFire(r: Pick<Reminder, "days" | "time">, now = new Date()): number | null {
  if (!r.days.length || !validTime(r.time)) return null;
  const [h, m] = r.time.split(":").map(Number);
  for (let back = 0; back <= 7; back++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - back, h, m, 0, 0);
    if (r.days.includes(wd(d)) && d.getTime() <= now.getTime()) return d.getTime();
  }
  return null;
}

/** Is it time for this reminder and has the client not marked it done since? Reminders from before it was created never count. */
export function isDue(r: Reminder, doneAt: number, now = new Date()): boolean {
  const t = lastFire(r, now);
  return t !== null && t > r.created && t > doneAt;
}

/** The day numbers phone notification schedules use: Sunday = 1 to Saturday = 7. */
export const phoneWeekday = (day: number) => ((day + 1) % 7) + 1;

const p2 = (n: number) => String(n).padStart(2, "0");
const BYDAY = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"];
/**
 * Calendar events for a client's scheduled reminders: one repeating event each, with no time zone so it is the same clock time wherever the calendar is read.
 * Returns the lines to put inside a calendar file. Form review reminders have no time and are left out.
 */
export function reminderEvents(list: Reminder[], today: string, link?: string, now = new Date()): string[] {
  const out: string[] = [];
  const stamp = `${now.getUTCFullYear()}${p2(now.getUTCMonth() + 1)}${p2(now.getUTCDate())}T${p2(now.getUTCHours())}${p2(now.getUTCMinutes())}${p2(now.getUTCSeconds())}Z`;
  for (const r of list) {
    if (!r.days.length || !validTime(r.time) || r.active === false) continue;
    // the series starts on the first of its days that is today or later
    const base = new Date(`${today}T12:00:00Z`);
    let first = "";
    for (let i = 0; i < 7 && !first; i++) { const d = new Date(base.getTime() + i * 864e5); if (r.days.includes((d.getUTCDay() + 6) % 7)) first = `${d.getUTCFullYear()}${p2(d.getUTCMonth() + 1)}${p2(d.getUTCDate())}`; }
    const [h, m] = r.time.split(":").map(Number), end = h * 60 + m + 15;
    const hhmm = (mins: number) => `${p2(Math.floor(mins / 60) % 24)}${p2(mins % 60)}00`;
    out.push("BEGIN:VEVENT", `UID:reminder-${r.id.replace(/[^\w.-]/g, "_")}@ledger`, `DTSTAMP:${stamp}`, `DTSTART:${first}T${hhmm(h * 60 + m)}`, `DTEND:${first}T${hhmm(end)}`,
      r.days.length === 7 ? "RRULE:FREQ=DAILY" : `RRULE:FREQ=WEEKLY;BYDAY=${r.days.map((d) => BYDAY[d]).join(",")}`,
      `SUMMARY:${esc(r.title)}`, `DESCRIPTION:${esc([r.body, r.link, link].filter(Boolean).join("\n"))}`, "TRANSP:TRANSPARENT",
      "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(r.title)}`, "TRIGGER:PT0S", "END:VALARM", "END:VEVENT");
  }
  return out;
}

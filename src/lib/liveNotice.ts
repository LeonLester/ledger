import type { Session } from "../types";
import { working } from "./math";

/** What the notification bar shows while a session is running. Times are milliseconds since 1970. */
export interface LiveNotice {
  /** the session name */ title: string;
  /** where you are: exercise and set */ text: string;
  /** what comes after the rest, shown while resting and when the rest ends */ next: string;
  /** progress, for example "7 of 18 sets" */ detail: string;
  /** when the session started: the elapsed clock counts from here */ start: number;
  /** when the rest ends, or 0 when not resting */ restUntil: number;
}

/** A session still counts as running this long after it started, so a forgotten one does not stay in the bar for days. */
export const LIVE_MAX_MS = 8 * 36e5;

/** The session to show: the open one if it is still active, otherwise one that was started recently and has a set done in it. */
export function liveSession(sessions: Session[], openId: string | null, now: number): Session | null {
  let best: Session | null = null;
  for (const s of sessions) {
    if (s.status !== "active" || !s.started || now - s.started > LIVE_MAX_MS) continue;
    const open = s.id === openId;
    const worked = s.kind === "timed" ? !!s.blocks?.some((b) => b.result) : s.exercises.some((e) => working(e.sets).some((x) => x.done));
    if (!open && !worked) continue;
    if (open) return s;
    if (!best || (s.started ?? 0) > (best.started ?? 0)) best = s;
  }
  return best;
}

/** The first set not done, in plan order, as "Bench press, set 3 of 4". */
function where(s: Session): { text: string; done: number; total: number } {
  let done = 0, total = 0, text = "";
  for (const e of s.exercises) {
    const sets = working(e.sets);
    for (let i = 0; i < sets.length; i++) {
      total++;
      if (sets[i].done) done++;
      else if (!text) text = `${e.exercise}, set ${i + 1} of ${sets.length}`;
    }
  }
  return { text, done, total };
}

/** The notification for a session, or null when there is nothing to show. */
export function liveNotice(s: Session | null, rest: { until: number } | null, now: number): LiveNotice | null {
  const restUntil = rest && rest.until > now ? rest.until : 0;
  if (!s) return restUntil ? { title: "Rest", text: "", next: "Next set", detail: "", start: now, restUntil } : null;
  const start = s.started ?? now;
  if (s.kind === "timed") {
    const blocks = s.blocks ?? [], done = blocks.filter((b) => b.result).length;
    const text = done < blocks.length ? `Block ${done + 1} of ${blocks.length}, ${blocks[done].name}` : "All blocks done";
    return { title: s.name, text, next: text, detail: `${done} of ${blocks.length} blocks`, start, restUntil: 0 };
  }
  const w = where(s);
  const text = w.text || "All sets done. Finish when you are ready.";
  return { title: s.name, text, next: w.text ? `Next: ${w.text}` : "That was the last set", detail: w.total ? `${w.done} of ${w.total} sets` : "", start, restUntil };
}

/** Two notices that look the same to the person reading them. The clock ticks by itself, so only the facts are compared. */
export const noticeKey = (n: LiveNotice | null) => (n ? [n.title, n.text, n.next, n.detail, n.start, n.restUntil].join("|") : "");

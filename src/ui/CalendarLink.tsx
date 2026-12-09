import { useEffect, useState } from "react";
import { Copy, ExternalLink } from "lucide-react";
import { api } from "../api";
import { useStore } from "../store";
import { openUrl } from "../native";
import { Fold } from "./common";

/** Your calendar app, kept in step with the plan: a usual start time, and a private link Google Calendar (or any calendar) can subscribe to. */
export function CalendarLink() {
  const { schedule, saveSchedule, say } = useStore();
  const [url, setUrl] = useState<string | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  /** the calendar your coach keeps for you, if they made one */
  const [coach, setCoach] = useState<{ url: string; name: string | null } | null>(null);
  useEffect(() => { let on = true; api<{ url: string | null; coachUrl?: string | null; coachName?: string | null }>("/api/cal").then((r) => { if (!on) return; setUrl(r.url); setCoach(r.coachUrl ? { url: r.coachUrl, name: r.coachName ?? null } : null); }).catch(() => on && setUrl(undefined)); return () => { on = false; }; }, []);
  const call = async (method: "POST" | "DELETE", done: string) => {
    setBusy(true);
    try { const r = await api<{ url: string | null }>("/api/cal", {}, method); setUrl(r.url); say(done); } catch (e) { say((e as Error).message); }
    setBusy(false);
  };
  const copy = async () => { try { await navigator.clipboard.writeText(url!); say("Link copied"); } catch { say("Select the link and copy it"); } };
  const mins = schedule.mins ?? 75;
  return (
    <Fold title="Google Calendar" hint="Your usual time, and a link to subscribe">
      {coach && <div className="stack" style={{ gap: 8 }}>
        <b className="small">{coach.name ? `${coach.name}'s calendar for you` : "Your coach's calendar for you"}</b>
        <p className="dim small">Check-ins, form video days and your reminders, set by your coach. Add it to Google Calendar once and it keeps itself up to date. It is separate from your workouts below.</p>
        <div className="row wrap">
          <button className="btn" onClick={() => void openUrl(`https://calendar.google.com/calendar/r?cid=${encodeURIComponent(coach.url.replace(/^https?:/, "webcal:"))}`)}><ExternalLink size={16} /> Add to Google Calendar</button>
          <button className="btn ghost" onClick={() => void (async () => { try { await navigator.clipboard.writeText(coach.url); say("Link copied"); } catch { say("Could not copy the link"); } })()}><Copy size={16} /> Copy link</button>
        </div>
      </div>}
      <div className="row wrap" style={{ gap: 12, alignItems: "end" }}>
        <label className="field" style={{ flex: "1 1 140px" }}><span>Usual start time</span><input className="input" type="time" value={schedule.t ?? ""} onChange={(e) => saveSchedule({ ...schedule, t: e.target.value || undefined })} /></label>
        <label className="field" style={{ flex: "1 1 140px" }}><span>How long</span>
          <select className="input" value={mins} onChange={(e) => saveSchedule({ ...schedule, mins: Number(e.target.value) })}>{[30, 45, 60, 75, 90, 120, 150].map((m) => <option key={m} value={m}>{m} minutes</option>)}</select></label>
      </div>
      <p className="faint xs">{schedule.t ? `Workouts go in your calendar at ${schedule.t}, unless you give one its own time.` : "With no time set, workouts are all day entries."} Add to Google Calendar, in a workout's sheet, uses this too.</p>

      <div className="stack" style={{ gap: 8 }}>
        <b className="small">Subscribe to the whole plan</b>
        <p className="dim small">One link puts every planned workout in Google Calendar, Apple Calendar or Outlook, and keeps it in step when you move one. Anyone with the link can see your workout names and dates, so keep it private.</p>
        {url === undefined && <p className="faint xs">The link needs a connection. Try again when you are online.</p>}
        {url === null && <button className="btn" style={{ justifySelf: "start" }} disabled={busy} onClick={() => void call("POST", "Calendar link created")}>Create my calendar link</button>}
        {url && <>
          <div className="row" style={{ gap: 8, flexWrap: "nowrap" }}>
            <input className="input" readOnly aria-label="Calendar link" value={url} onFocus={(e) => e.currentTarget.select()} />
            <button className="btn icon" aria-label="Copy the link" onClick={() => void copy()}><Copy size={18} /></button>
          </div>
          <div className="row wrap">
            <button className="btn" onClick={() => void openUrl(`https://calendar.google.com/calendar/r?cid=${encodeURIComponent(url.replace(/^https?:/, "webcal:"))}`)}><ExternalLink size={16} /> Add to Google Calendar</button>
            <button className="btn ghost" disabled={busy} onClick={() => confirm("Make a new link? The old one stops working, so you will need to subscribe again.") && void call("POST", "New calendar link")}>Make a new link</button>
            <button className="btn ghost danger" disabled={busy} onClick={() => confirm("Turn the link off? Calendars that use it stop updating.") && void call("DELETE", "Calendar link turned off")}>Turn off</button>
          </div>
          <p className="faint xs">Google Calendar reads a subscribed link when it likes, often only every half a day, so a change can take that long to show. For one workout right now, use Add to Google Calendar in its sheet. If the button above does not work, open Google Calendar on a computer, choose Other calendars, From URL, and paste the link.</p>
        </>}
      </div>
    </Fold>
  );
}

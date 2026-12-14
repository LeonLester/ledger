import { useRef, useState } from "react";
import { Copy, ExternalLink, Pencil, Trash2 } from "lucide-react";
import { api } from "../api";
import { useStore } from "../store";
import { openUrl } from "../native";
import { cleanUrl, hostOf } from "../lib/links";
import { todayISO } from "../lib/calendar";
import { DURATIONS, MAX_TIMES, QUICK_TITLES, cleanCount, cleanEvery, cleanUnit, lastDate, repeatText, type CoachEvent, type RepeatUnit } from "../lib/coachcal";
import type { ClientView } from "../lib/view";

const dayText = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" });

/**
 * The calendar you keep for one client. They subscribe once to its link in Google Calendar (or Apple Calendar, Outlook) and whatever you add
 * here lands in their calendar: check-ins, the day to send form videos, a call. Their reminders go in the same calendar.
 */
export function ClientCalendar({ client, reload }: { client: ClientView; reload: () => Promise<void> }) {
  const say = useStore((s) => s.say);
  const { url, events } = client.calendar;
  const [busy, setBusy] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [link, setLink] = useState("");
  const [date, setDate] = useState(todayISO());
  const [time, setTime] = useState("");
  const [mins, setMins] = useState(15);
  /** "once", or the unit the entry repeats in */
  const [repeat, setRepeat] = useState<"once" | RepeatUnit>("once");
  const [every, setEvery] = useState(1);
  const [times, setTimes] = useState(4);
  const [editing, setEditing] = useState<string | null>(null);
  const form = useRef<HTMLElement>(null);
  const today = todayISO();

  const post = async (payload: Record<string, unknown>, done: string, then?: () => void) => {
    setBusy(true);
    try { await api(`/api/coach/clients/${client.id}/calendar`, payload); then?.(); say(done); await reload(); } catch (e) { say((e as Error).message); } finally { setBusy(false); }
  };
  const copy = async () => { try { await navigator.clipboard.writeText(url!); say("Link copied"); } catch { say("Select the link and copy it"); } };
  const reset = () => { setEditing(null); setTitle(""); setBody(""); setLink(""); setTime(""); setMins(15); setDate(todayISO()); setRepeat("once"); setEvery(1); setTimes(4); };
  const edit = (e: CoachEvent) => {
    setEditing(e.id); setTitle(e.title); setBody(e.body ?? ""); setLink(e.link ?? ""); setDate(e.date); setTime(e.time); setMins(e.mins || 15);
    setRepeat(e.count > 1 ? cleanUnit(e.unit) : "once"); setEvery(cleanEvery(e.every)); setTimes(e.count > 1 ? e.count : 4);
    setTimeout(() => form.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  };
  const save = () => {
    const l = link.trim() ? cleanUrl(link) : null;
    if (link.trim() && !l) { say("That is not a web link. Paste the full address, for example https://youtu.be/..."); return; }
    const unit = repeat === "once" ? "week" : repeat;
    void post({ op: editing ? "update" : "event", id: editing ?? undefined, title: title.trim(), body: body.trim(), link: l ?? undefined, date, time, mins, unit, every: repeat === "once" ? 1 : every, count: repeat === "once" ? 1 : cleanCount(times, unit) }, editing ? "Entry updated" : "Added to the calendar", reset);
  };
  const upcoming = events.filter((e) => lastDate(e) >= today), past = events.filter((e) => lastDate(e) < today).reverse();
  const row = (e: CoachEvent) => (
    <div key={e.id} className="row between" style={{ gap: 8, alignItems: "flex-start", opacity: lastDate(e) < today ? 0.55 : 1 }}>
      <div style={{ minWidth: 0 }}>
        <div><b><span className="kdot rec" aria-hidden="true" />{e.title}</b></div>
        <div className="dim small">{dayText(e.date)}{e.time ? ` at ${e.time}` : ", all day"}{e.count > 1 ? `, ${repeatText(e)}` : ""}{e.link ? `, link to ${hostOf(e.link)}` : ""}</div>
        {e.body && <div className="faint xs" style={{ overflowWrap: "anywhere" }}>{e.body}</div>}
      </div>
      <div className="row" style={{ gap: 0, flex: "none" }}>
      <button className="btn ghost icon sm" aria-label={`Edit ${e.title}`} disabled={busy} onClick={() => edit(e)}><Pencil size={16} /></button>
      <button className="btn ghost icon sm act-remove" aria-label={`Delete ${e.title}`} disabled={busy} onClick={() => { if (confirm(`Delete "${e.title}" from ${client.name}'s calendar?`)) void post({ op: "delete", id: e.id }, "Deleted", () => editing === e.id && reset()); }}><Trash2 size={16} /></button>
      </div>
    </div>
  );

  return (
    <>
      <section className="panel stack" style={{ padding: 10 }}>
        <div><h3>Calendar for {client.name}</h3>
          <p className="dim small">One private calendar that you control. {client.name} adds the link to Google Calendar once, and everything you put here, plus their reminders, shows up there and stays in step. They also see the link in their own app, under Calendar.</p></div>
        {!url && <button className="btn" style={{ justifySelf: "start" }} disabled={busy} onClick={() => void post({ op: "link" }, "Calendar link created")}>Create {client.name}'s calendar link</button>}
        {url && <>
          <div className="row" style={{ gap: 8, flexWrap: "nowrap" }}>
            <input className="input" readOnly aria-label="Coach calendar link" value={url} onFocus={(e) => e.currentTarget.select()} />
            <button className="btn icon" aria-label="Copy the link" onClick={() => void copy()}><Copy size={18} /></button>
          </div>
          <div className="row wrap">
            <button className="btn" onClick={() => void openUrl(`https://calendar.google.com/calendar/r?cid=${encodeURIComponent(url.replace(/^https?:/, "webcal:"))}`)}><ExternalLink size={16} /> Add to my Google Calendar</button>
            <button className="btn ghost" disabled={busy} onClick={() => confirm(`Make a new link? The old one stops working and ${client.name} has to subscribe again.`) && void post({ op: "link" }, "New calendar link")}>Make a new link</button>
            <button className="btn ghost danger" disabled={busy} onClick={() => confirm(`Turn the link off? ${client.name}'s calendar stops updating.`) && void post({ op: "off" }, "Calendar link turned off")}>Turn off</button>
          </div>
          <p className="faint xs">Send the link to {client.name}, or tell them to open Ledger and tap Add to Google Calendar under Calendar. Anyone with the link sees these entries, so do not post it in public. Google Calendar reads a subscribed link when it likes, often only every half a day, so a new entry can take that long to show.</p>
        </>}
      </section>

      <section className="panel stack" style={{ padding: 10 }} ref={form}>
        <h3>{editing ? "Edit entry" : "Add to the calendar"}</h3>
        {!editing && <div className="row wrap" style={{ gap: 6 }}>{QUICK_TITLES.map((t) => <button key={t} className="btn sm" onClick={() => setTitle(t)}>{t}</button>)}</div>}
        <label className="field"><span>Title</span><input className="input" maxLength={80} placeholder="Weekly check-in" value={title} onChange={(e) => setTitle(e.target.value)} /></label>
        <label className="field"><span>Message (optional)</span><textarea className="input" style={{ minHeight: 72, padding: 8 }} maxLength={500} value={body} onChange={(e) => setBody(e.target.value)} /></label>
        <label className="field"><span>Link (optional)</span><input className="input" inputMode="url" autoCapitalize="none" autoCorrect="off" maxLength={300} placeholder="https://..." value={link} onChange={(e) => setLink(e.target.value)} /></label>
        <div className="row wrap" style={{ gap: 12, alignItems: "end" }}>
          <label className="field" style={{ flex: "1 1 140px" }}><span>Date</span><input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
          <label className="field" style={{ flex: "1 1 120px" }}><span>Time on their clock</span><input className="input" type="time" value={time} onChange={(e) => setTime(e.target.value)} /></label>
          <label className="field" style={{ flex: "1 1 120px" }}><span>How long</span>
            <select className="input" value={mins} disabled={!time} onChange={(e) => setMins(Number(e.target.value))}>{DURATIONS.map((m) => <option key={m} value={m}>{m} minutes</option>)}</select></label>
          <label className="field" style={{ flex: "1 1 140px" }}><span>Repeat</span>
            <select className="input" value={repeat} onChange={(e) => setRepeat(e.target.value as "once" | RepeatUnit)}>
              <option value="once">Does not repeat</option><option value="day">Daily</option><option value="week">Weekly</option><option value="month">Monthly</option>
            </select></label>
          {repeat !== "once" && <>
            <label className="field" style={{ flex: "1 1 90px" }}><span>Every ({repeat}s)</span><input className="input" type="number" min={1} max={12} value={every} onChange={(e) => setEvery(cleanEvery(e.target.value))} /></label>
            <label className="field" style={{ flex: "1 1 90px" }}><span>Times in all</span><input className="input" type="number" min={2} max={MAX_TIMES[repeat]} value={times} onChange={(e) => setTimes(Math.max(2, cleanCount(e.target.value, repeat)))} /></label>
          </>}
        </div>
        <p className="faint xs">Leave the time empty for an all day entry. {repeat === "once" ? "It happens once." : `It happens ${repeatText({ count: times, unit: repeat, every })} from the date above, the last one on ${dayText(lastDate({ date, count: times, unit: repeat, every }))}.`}</p>
        <div className="row"><button className="btn primary" disabled={busy || !title.trim() || !date} onClick={save}>{editing ? "Save changes" : "Add entry"}</button>{editing && <button className="btn ghost" disabled={busy} onClick={reset}>Cancel</button>}</div>
      </section>

      <section className="panel stack" style={{ padding: 10 }}>
        <div className="row between wrap"><h3>On the calendar</h3><span className="pill">{upcoming.length}</span></div>
        {upcoming.length === 0 && <p className="dim small">Nothing coming up.</p>}
        {upcoming.map(row)}
        {past.length > 0 && <details><summary className="dim small">Earlier ({past.length})</summary><div className="stack" style={{ marginTop: 8 }}>{past.map(row)}</div></details>}
      </section>
    </>
  );
}

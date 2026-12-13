import { useRef, useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { api } from "../api";
import { useStore } from "../store";
import { cleanUrl, hostOf } from "../lib/links";
import { DAY_NAMES, KINDS, PRESETS, type Reminder, type ReminderKind } from "../lib/reminders";
import type { ClientView } from "../lib/view";
import { ClientCalendar } from "./ClientCalendar";

const when = (days: number[], time: string) => (days.length === 7 ? `every day at ${time}` : days.length ? `${days.map((d) => DAY_NAMES[d]).join(", ")} at ${time}` : "at the start of every session");

/** Reminders for one client: weekly physique and nutrition check-ins, form videos before each session, or anything else. They show on the client's Train screen, as a phone notification on Android, and in their calendar link. */
export function ClientReminders({ client, reload }: { client: ClientView; reload: () => Promise<void> }) {
  const say = useStore((s) => s.say);
  const [busy, setBusy] = useState(false);
  const [kind, setKind] = useState<ReminderKind>("custom");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [link, setLink] = useState("");
  const [days, setDays] = useState<number[]>([]);
  const [time, setTime] = useState("09:00");
  const [editing, setEditing] = useState<string | null>(null);
  const form = useRef<HTMLElement>(null);
  const reset = () => { setEditing(null); setKind("custom"); setTitle(""); setBody(""); setLink(""); setDays([]); setTime("09:00"); };
  const edit = (r: Reminder) => {
    setEditing(r.id); setKind(r.kind); setTitle(r.title); setBody(r.body ?? ""); setLink(r.link ?? ""); setDays(r.days); setTime(r.time === "00:00" && r.kind === "form" ? "09:00" : r.time);
    setTimeout(() => form.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  };
  const post = async (payload: unknown, done: string, then?: () => void) => {
    setBusy(true);
    try { await api(`/api/coach/clients/${client.id}/reminders`, payload); then?.(); say(done); await reload(); } catch (e) { say((e as Error).message); } finally { setBusy(false); }
  };
  const has = (k: ReminderKind) => client.reminders.some((r) => r.kind === k && k !== "custom");
  const fill = (p: (typeof PRESETS)[number]) => { setKind(p.kind); setTitle(p.title); setBody(p.body); setDays(p.days); setTime(p.time); setLink(""); };
  const valid = title.trim() && (kind === "form" || days.length > 0);
  return (
    <div className="stack-lg">
      <ClientCalendar client={client} reload={reload} />
      <section className="panel stack" style={{ padding: 10 }}>
        <div><h3>Reminders for {client.name}</h3><p className="dim small">They show on {client.name}'s Train screen when they come up, as a phone notification on the Android app, and in their coach calendar (Google Calendar, Apple Calendar), once you have made its link above. Form videos open by themselves at the start of each session.</p></div>
        <div className="row wrap">
          {PRESETS.map((p) => <button key={p.id} className="btn sm" disabled={busy || (has(p.kind) && p.kind === "form")} onClick={() => p.kind === "form" ? void post({ kind: p.kind, title: p.title, body: p.body }, "Form videos will open before every session") : fill(p)}>{p.label}</button>)}
        </div>
        <p className="faint xs">Weekly presets fill in the form below so you can change the text, day and time before you save. Add the links themselves under the Form tab.</p>
      </section>

      <section className="panel stack" style={{ padding: 10 }} ref={form}>
        <h3>{editing ? "Edit reminder" : "New reminder"}</h3>
        <label className="field"><span>Kind</span>
          <select className="input" value={kind} onChange={(e) => setKind(e.target.value as ReminderKind)}>{KINDS.map((k) => <option key={k.kind} value={k.kind}>{k.label}</option>)}</select></label>
        <label className="field"><span>Title</span><input className="input" maxLength={80} placeholder="Weekly physique update" value={title} onChange={(e) => setTitle(e.target.value)} /></label>
        <label className="field"><span>Message (optional)</span><textarea className="input" style={{ minHeight: 72, padding: 8 }} maxLength={500} value={body} onChange={(e) => setBody(e.target.value)} /></label>
        <label className="field"><span>Link (optional)</span><input className="input" inputMode="url" autoCapitalize="none" autoCorrect="off" maxLength={300} placeholder="https://..." value={link} onChange={(e) => setLink(e.target.value)} /></label>
        {kind !== "form" && <>
          <div className="field"><span>Days</span>
            <div className="row wrap" style={{ gap: 6 }}>
              {DAY_NAMES.map((d, i) => <button key={d} className={`btn sm ${days.includes(i) ? "primary" : ""}`} aria-pressed={days.includes(i)} onClick={() => setDays(days.includes(i) ? days.filter((x) => x !== i) : [...days, i].sort())}>{d}</button>)}
              <button className="btn sm ghost" onClick={() => setDays(days.length === 7 ? [] : [0, 1, 2, 3, 4, 5, 6])}>{days.length === 7 ? "Clear" : "Every day"}</button>
            </div></div>
          <label className="field"><span>Time on their clock</span><input className="input" type="time" value={time} onChange={(e) => setTime(e.target.value)} /></label>
        </>}
        {kind === "form" && <p className="faint xs">A form review reminder has no day or time. At the start of every session {client.name} sees the form videos saved for that session's exercises.</p>}
        <button className="btn primary" style={{ justifySelf: "start" }} disabled={busy || !valid}
          onClick={() => { const l = link.trim() ? cleanUrl(link) : null; if (link.trim() && !l) { say("That is not a web link. Paste the full address, for example https://youtu.be/..."); return; } void post({ id: editing ?? undefined, kind, title: title.trim(), body: body.trim(), link: l ?? undefined, days, time }, editing ? "Reminder updated" : "Reminder saved", reset); }}>{editing ? "Save changes" : "Save reminder"}</button>
        {editing && <button className="btn ghost" style={{ justifySelf: "start" }} disabled={busy} onClick={reset}>Cancel</button>}
      </section>

      <section className="panel stack" style={{ padding: 10 }}>
        <div className="row between wrap"><h3>Active reminders</h3><span className="pill">{client.reminders.length}</span></div>
        {client.reminders.length === 0 && <p className="dim small">None yet.</p>}
        {client.reminders.map((r) => (
          <div key={r.id} className="row between" style={{ gap: 8, alignItems: "flex-start", opacity: r.active === false ? 0.55 : 1 }}>
            <div style={{ minWidth: 0 }}>
              <div><b>{r.title}</b> <span className="pill">{KINDS.find((k) => k.kind === r.kind)?.label}</span></div>
              <div className="dim small">{when(r.days, r.time)}{r.link ? `, link to ${hostOf(r.link)}` : ""}{r.active === false ? ", paused" : ""}</div>
              {r.body && <div className="faint xs" style={{ overflowWrap: "anywhere" }}>{r.body}</div>}
            </div>
            <div className="row" style={{ gap: 4, flex: "none" }}>
              <button className="btn ghost icon sm" aria-label={`Edit ${r.title}`} disabled={busy} onClick={() => edit(r)}><Pencil size={16} /></button>
              <button className="btn sm ghost" disabled={busy} onClick={() => void post({ id: r.id, active: r.active === false }, r.active === false ? "Reminder on" : "Reminder paused")}>{r.active === false ? "Turn on" : "Pause"}</button>
              <button className="btn ghost icon sm act-remove" aria-label={`Delete ${r.title}`} disabled={busy} onClick={() => { if (confirm(`Delete "${r.title}"?`)) void (async () => { setBusy(true); try { await api(`/api/coach/clients/${client.id}/reminders`, { id: r.id }, "DELETE"); await reload(); } catch (e) { say((e as Error).message); } finally { setBusy(false); } })(); }}><Trash2 size={16} /></button>
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}

import { useMemo, useState } from "react";
import { CalendarPlus, ChevronLeft, ChevronRight, Download, ExternalLink, Play, Plus } from "lucide-react";
import { useStore } from "../store";
import { addDays, addMonths, anchorOf, byDate, cycleOf, diffDays, entriesBetween, googleLink, ics, isDate, isRolling, monthDays, place, planned, putPlanned, remove, shiftLater, todayISO, weekDays, addWorkout, type CalInput, type Entry } from "../lib/calendar";
import { dayLong, dayShort, fmt } from "../lib/calfmt";
import { uid } from "../lib/math";
import { openUrl, isNative } from "../native";
import { Seg, Sheet, useView } from "./common";
import { CalendarLink } from "./CalendarLink";

const WD = [0, 1, 2, 3, 4, 5, 6].map((i) => addDays("2026-12-07", i));
const go = (tab: string) => window.dispatchEvent(new CustomEvent("ledger:tab", { detail: tab }));
const STATE: Record<Entry["state"], string> = { done: "Logged", active: "In progress", planned: "Planned", missed: "Missed" };

/** The plan, your logged sessions and anything you added, on a calendar. Planned workouts can be moved, and sent to Google Calendar. */
export function CalendarView() {
  const { mesos, sessions, split, schedule, settings, saveSchedule, saveMeso, say, startSession, addExtraSession } = useStore();
  const today = todayISO();
  const meso = mesos.find((m) => m.id === settings.activeMeso);
  const anchor = meso ? anchorOf(meso, settings.mesoStart, true, today, settings.week) : null;
  const inp: CalInput = useMemo(() => ({ meso, sessions, split, start: anchor?.date ?? null, schedule, today }), [meso, sessions, split, anchor?.date, schedule, today]);
  const [view, setView] = useView("calendar", "month", ["month", "week"] as const);
  const [cursor, setCursor] = useState(today);
  const [sel, setSel] = useState(today);
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [drag, setDrag] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);

  const days = view === "month" ? monthDays(cursor) : weekDays(cursor);
  const list = useMemo(() => entriesBetween(inp, days[0], days[days.length - 1]), [inp, days[0], days[days.length - 1]]); // eslint-disable-line react-hooks/exhaustive-deps
  const by = useMemo(() => byDate(list), [list]);
  const live = useMemo(() => (open ? entriesBetween(inp, "1900-01-01", "2999-12-31").find((e) => e.key === open) : undefined), [inp, open]);
  const month = cursor.slice(0, 7);
  const step = (n: number) => setCursor(view === "month" ? addMonths(cursor, n) : addDays(cursor, 7 * n));
  const title = view === "month" ? fmt(cursor, { month: "long", year: "numeric" }) : `${fmt(days[0], { day: "numeric", month: "short" })} - ${fmt(days[6], { day: "numeric", month: "short", year: "numeric" })}`;
  const rolling = !!meso && isRolling(meso);

  const dropOn = (d: string) => {
    const e = drag ? planned(inp).placed.find((x) => x.key === drag) : undefined;
    setDrag(null); setOver(null);
    if (!e || e.date === d) return;
    saveSchedule(place(schedule, e, { d })); say(`${e.name} moved to ${dayShort(d)}`);
  };
  const begin = (e: Entry) => {
    if (e.sessionId) useStore.setState({ openSession: e.sessionId });
    else if (e.planId && e.week) { startSession(e.week, e.name); saveSchedule(remove(schedule, e)); }
    else if (e.addedId) { addExtraSession(settings.week, e.name); saveSchedule(remove(schedule, e)); }
    setOpen(null); go("train");
  };

  /** one workout in a day: a button that opens its sheet. Planned ones can be dragged to another day. */
  const item = (e: Entry, wide: boolean) => {
    const can = !e.sessionId;
    return (
      <button key={e.key} className={wide ? "cal-item" : "cal-chip"} data-s={e.state} draggable={can} onDragStart={(ev) => { if (!can) return; setDrag(e.key); ev.dataTransfer.setData("text/plain", e.key); ev.dataTransfer.effectAllowed = "move"; }} onDragEnd={() => { setDrag(null); setOver(null); }}
        aria-label={`${e.name}, ${STATE[e.state]}, ${dayLong(e.date)}`} onClick={(ev) => { ev.stopPropagation(); setSel(e.date); setOpen(e.key); }}>
        {wide ? <>
          <span className="cal-name"><b>{e.name}</b><span className="faint xs">{[e.time, e.detail && e.state !== "done" ? e.detail : e.extra ? "Added by you" : "", e.moved ? "Moved" : ""].filter(Boolean).join(" · ")}</span></span>
          <span className={`pill ${e.state === "done" ? "ok" : e.state === "missed" ? "warn" : e.state === "active" ? "acc" : ""}`}>{STATE[e.state]}</span>
        </> : e.name}
      </button>
    );
  };
  const cell = (d: string, wide: boolean) => {
    const xs = by.get(d) ?? [];
    return (
      <div key={d} className={wide ? "cal-row" : "cal-day"} data-today={d === today || undefined} data-sel={(!wide && d === sel) || undefined} data-out={(!wide && d.slice(0, 7) !== month) || undefined} data-over={over === d || undefined}
        onDragOver={(ev) => { if (drag) { ev.preventDefault(); if (over !== d) setOver(d); } }} onDrop={(ev) => { ev.preventDefault(); dropOn(d); }} onDragLeave={() => over === d && setOver(null)}
        {...(wide ? {} : { onClick: () => setSel(d) })}>
        {wide
          ? <><div className="cal-rowhead"><b>{fmt(d, { weekday: "short" })}</b><span className="num">{fmt(d, { day: "numeric", month: "short" })}</span>{d === today && <span className="pill acc">Today</span>}<button className="btn ghost icon sm" style={{ marginLeft: "auto" }} aria-label={`Add a workout on ${dayLong(d)}`} onClick={() => setAdding(d)}><Plus size={18} /></button></div>
            <div className="cal-items">{xs.map((e) => item(e, true))}{xs.length === 0 && <span className="faint xs">Nothing planned</span>}</div></>
          : <><button className="cal-num num" aria-pressed={d === sel} aria-label={`${dayLong(d)}${xs.length ? `, ${xs.length} ${xs.length === 1 ? "workout" : "workouts"}` : ""}`} onClick={() => setSel(d)}>{Number(d.slice(8))}</button><div className="cal-chips">{xs.slice(0, 3).map((e) => item(e, false))}{xs.length > 3 && <span className="faint xs">+{xs.length - 3}</span>}</div></>}
      </div>
    );
  };

  const selected = entriesBetween(inp, sel, sel);

  return (
    <div className="stack">
      {meso && <StartLine meso={meso} start={anchor!.date} set={anchor!.set} rolling={rolling} onEdit={() => setStarting(true)} onConfirm={() => { saveMeso({ ...meso, start: anchor!.date }); say("Start date saved"); }} />}
      <div className="row between wrap">
        <div className="row" style={{ gap: 4 }}>
          <button className="btn icon" aria-label={view === "month" ? "Previous month" : "Previous week"} onClick={() => step(-1)}><ChevronLeft /></button>
          <h2 style={{ minWidth: "9ch", textAlign: "center", textTransform: "capitalize" }} aria-live="polite">{title}</h2>
          <button className="btn icon" aria-label={view === "month" ? "Next month" : "Next week"} onClick={() => step(1)}><ChevronRight /></button>
        </div>
        <div className="row"><button className="btn sm" onClick={() => { setCursor(today); setSel(today); }}>Today</button><Seg value={view} onChange={setView} label="Calendar view" options={[{ v: "month", label: "Month" }, { v: "week", label: "Week" }]} /></div>
      </div>

      {view === "month"
        ? <>
          <div className="cal-month" role="group" aria-label={title}>
            {WD.map((d) => <div key={d} className="cal-wd faint xs" aria-hidden="true">{fmt(d, { weekday: "short" })}</div>)}
            {days.map((d) => cell(d, false))}
          </div>
          <section className="panel stack" style={{ padding: 16 }} aria-label={dayLong(sel)}>
            <div className="row between"><h3 style={{ textTransform: "capitalize" }}>{dayLong(sel)}</h3><button className="btn sm" onClick={() => setAdding(sel)}><Plus size={16} /> Add a workout</button></div>
            {selected.length === 0 ? <p className="dim small">{sel < today ? "Nothing was logged on this day." : "Nothing planned. Add a workout or drag one here from another day."}</p> : <div className="stack" style={{ gap: 8 }}>{selected.map((e) => item(e, true))}</div>}
          </section>
        </>
        : <div className="stack" style={{ gap: 8 }}>{days.map((d) => cell(d, true))}</div>}

      <p className="faint xs">{rolling ? `This program repeats every ${cycleOf(meso!)} days, so its sessions drift across the weekdays. ` : ""}Tap a workout to start it, move it, or add it to Google Calendar.{!isNative && " On a computer you can also drag a planned workout to another day."}</p>
      <CalendarLink />

      {live && <WorkoutSheet e={live} inp={inp} onClose={() => setOpen(null)} onStart={() => begin(live)} />}
      {adding && <AddSheet date={adding} inp={inp} onClose={() => setAdding(null)} />}
      {starting && meso && <StartSheet start={anchor!.date} onClose={() => setStarting(false)} onSave={(d) => { saveMeso({ ...meso, start: d }); setStarting(false); say("Start date saved"); }} />}
    </div>
  );
}

function StartLine({ meso, start, set, rolling, onEdit, onConfirm }: { meso: { name: string; flexible?: boolean }; start: string; set: boolean; rolling: boolean; onEdit: () => void; onConfirm: () => void }) {
  if (meso.flexible) return <p className="dim small">{meso.name} has no fixed weekdays, so nothing is placed for you. Add each workout to the day you will train it.</p>;
  if (!set) return (
    <section className="panel row between wrap" style={{ padding: 12, gap: 8, borderColor: "var(--accent)" }} role="status">
      <div style={{ flex: "1 1 220px" }}><b>Does week 1 start on {dayLong(start)}?</b><div className="dim small">That puts this week of {meso.name} on the calendar. {rolling ? "" : "Sessions go on their weekdays."}</div></div>
      <div className="row"><button className="btn sm" onClick={onEdit}>Pick another day</button><button className="btn sm primary" onClick={onConfirm}>Yes</button></div>
    </section>
  );
  return <div className="row between wrap" style={{ gap: 8 }}><span className="dim small">{meso.name}, week 1 starts {dayShort(start)}.</span><button className="btn ghost sm" onClick={onEdit}>Change</button></div>;
}

function StartSheet({ start, onClose, onSave }: { start: string; onClose: () => void; onSave: (d: string) => void }) {
  const [d, setD] = useState(start);
  return (
    <Sheet title="Week 1 starts on" onClose={onClose}>
      <p className="dim small">The plan is laid out from this day. Workouts you moved by hand stay where you put them.</p>
      <label className="field"><span>Date</span><input className="input" type="date" value={d} onChange={(e) => setD(e.target.value)} /></label>
      <button className="btn primary" disabled={!isDate(d)} onClick={() => onSave(d)}>Save</button>
    </Sheet>
  );
}

/** Everything you can do with one workout. */
function WorkoutSheet({ e, inp, onClose, onStart }: { e: Entry; inp: CalInput; onClose: () => void; onStart: () => void }) {
  const { schedule, saveSchedule, say } = useStore();
  const [later, setLater] = useState(false);
  const logged = !!e.sessionId;
  const mins = schedule.mins ?? 75;
  const time = e.time ?? schedule.t;
  const move = (d: string) => {
    if (!isDate(d) || d === e.date) return;
    saveSchedule(later ? shiftLater(inp, e.date, diffDays(d, e.date)) : place(schedule, e, { d }));
    say(later ? `This and later workouts moved to start on ${dayShort(d)}` : `Moved to ${dayShort(d)}`);
  };
  const link = typeof location === "undefined" ? undefined : location.origin;
  const google = () => void openUrl(googleLink({ name: e.name, date: e.date, time: e.time, detail: e.detail }, { time: schedule.t, mins, link }));
  const download = () => {
    const url = URL.createObjectURL(new Blob([ics([e], { name: "Ledger", time: schedule.t, mins, link })], { type: "text/calendar;charset=utf-8" }));
    const a = document.createElement("a"); a.href = url; a.download = `${e.name.replace(/[^\w-]+/g, "-").replace(/^-+|-+$/g, "") || "workout"}.ics`; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
  };
  return (
    <Sheet title={e.name} onClose={onClose}>
      <p className="dim small"><span style={{ textTransform: "capitalize" }}>{dayLong(e.date)}</span>{e.detail && !logged ? `. ${e.detail}` : ""}{e.moved ? `. Moved from ${e.home ? dayShort(e.home) : "its planned day"}` : ""}</p>
      <button className="btn primary" onClick={onStart}><Play size={16} /> {logged ? "Open the log" : e.state === "active" ? "Continue" : "Start now"}</button>
      {!logged && <>
        <div className="stack" style={{ gap: 8 }}>
          <span className="small dim"><b>Move to another day</b></span>
          <div className="row" style={{ gap: 8, flexWrap: "nowrap" }}>
            <button className="btn icon" aria-label="One day earlier" onClick={() => move(addDays(e.date, -1))}><ChevronLeft /></button>
            <input className="input" type="date" aria-label="Date" value={e.date} onChange={(ev) => move(ev.target.value)} />
            <button className="btn icon" aria-label="One day later" onClick={() => move(addDays(e.date, 1))}><ChevronRight /></button>
          </div>
          <label className="row" style={{ gap: 8, alignItems: "flex-start" }}><input type="checkbox" checked={later} onChange={(ev) => setLater(ev.target.checked)} /><span className="small">Move the workouts after this one by the same number of days. Use it when a missed day pushes the whole cycle back.</span></label>
        </div>
        <label className="field"><span>Start time</span>
          <div className="row" style={{ gap: 8, flexWrap: "nowrap" }}>
            <input className="input" type="time" value={e.time ?? ""} onChange={(ev) => saveSchedule(place(schedule, e, { t: ev.target.value || null }))} />
            {e.time && <button className="btn ghost sm" onClick={() => saveSchedule(place(schedule, e, { t: null }))}>Clear</button>}
          </div>
          <span className="faint xs">{e.time ? "For this workout only." : schedule.t ? `Blank uses your usual time, ${schedule.t}.` : "Blank makes it an all day entry in your calendar."}</span>
        </label>
        <div className="stack" style={{ gap: 8 }}>
          <span className="small dim"><b>Add to your calendar</b>{time ? `, ${time} for ${mins} minutes` : ", all day"}</span>
          <div className="row wrap"><button className="btn" onClick={google}><ExternalLink size={16} /> Google Calendar</button>{!isNative && <button className="btn" onClick={download}><Download size={16} /> Download .ics</button>}</div>
          <span className="faint xs">The .ics file opens in Apple, Outlook and most other calendars. For all your workouts at once, use the calendar link below the calendar.</span>
        </div>
        <button className="btn ghost danger" onClick={() => { saveSchedule(remove(schedule, e)); onClose(); say(e.addedId ? "Workout deleted" : "Back on its planned day"); }}>{e.addedId ? "Delete this workout" : e.moved ? "Put back on its planned day" : "Take off the calendar"}</button>
      </>}
    </Sheet>
  );
}

/** Put a workout on a day: one from the plan, or something of your own. */
function AddSheet({ date, inp, onClose }: { date: string; inp: CalInput; onClose: () => void }) {
  const { schedule, saveSchedule, say, settings } = useStore();
  const [name, setName] = useState("");
  const { placed, loose } = useMemo(() => planned(inp), [inp]);
  const wk = settings.week;
  const rows = [...placed.filter((e) => e.planId).map((e) => ({ id: e.planId!, name: e.name, week: e.week!, at: e.date })), ...loose.map((l) => ({ id: l.planId, name: l.name, week: l.week, at: null as string | null }))]
    .filter((r) => r.week === wk || r.week === wk + 1).sort((a, b) => a.week - b.week);
  const put = (id: string, n: string) => { saveSchedule(putPlanned(schedule, id, date)); say(`${n} on ${dayShort(date)}`); onClose(); };
  return (
    <Sheet title={`Add to ${dayShort(date)}`} onClose={onClose}>
      {rows.length > 0 && <div className="stack" style={{ gap: 8 }}>
        <span className="small dim"><b>From your plan</b></span>
        <div className="panel list">{rows.map((r) => (
          <button key={r.id} className="sess-row" onClick={() => put(r.id, r.name)}><div><div className="name">{r.name}</div><div className="dim small">Week {r.week}{r.at ? `, now on ${dayShort(r.at)}` : ", not on the calendar yet"}</div></div><CalendarPlus size={18} /></button>
        ))}</div>
      </div>}
      <form className="stack" style={{ gap: 8 }} onSubmit={(ev) => { ev.preventDefault(); if (!name.trim()) return; saveSchedule(addWorkout(schedule, uid(), date, name)); say(`${name.trim()} added on ${dayShort(date)}`); onClose(); }}>
        <label className="field"><span><b>Something else</b></span><input className="input" value={name} maxLength={60} placeholder="Hotel gym, run, mobility" onChange={(ev) => setName(ev.target.value)} /></label>
        <button className="btn primary" disabled={!name.trim()}>Add workout</button>
        <span className="faint xs">When you start it, Ledger opens an empty session you fill in as you go.</span>
      </form>
    </Sheet>
  );
}

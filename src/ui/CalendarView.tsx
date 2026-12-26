import { useEffect, useMemo, useRef, useState } from "react";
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

const HOUR = 44, SNAP = 15;
const toMin = (t: string) => { const [h, m] = t.split(":").map(Number); return (h || 0) * 60 + (m || 0); };
const toTime = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
/** Where a dragged workout is hovering: a day (month and list views), a time in a day's column, or a day's untimed strip. */
type Hit = { date: string; kind: "day" | "grid" | "allday"; t?: string };

/**
 * Drag a workout with a mouse or, after a short press, a finger. Drop targets are elements with data-drop (the date) and data-kind.
 * Pointer events instead of the browser's drag and drop, so it works on phones and in every browser.
 */
function useCalDrag(onDrop: (key: string, hit: Hit) => void) {
  const [drag, setDrag] = useState<{ key: string; name: string; x: number; y: number } | null>(null);
  const [hit, setHit] = useState<Hit | null>(null);
  const quiet = useRef(false);
  const cb = useRef(onDrop); cb.current = onDrop;
  const begin = (ev: React.PointerEvent, key: string, name: string, offY: number) => {
    if (ev.button !== 0 || !ev.isPrimary) return;
    const touch = ev.pointerType !== "mouse";
    const sx = ev.clientX, sy = ev.clientY;
    let on = false, timer = 0, last: Hit | null = null;
    const find = (x: number, y: number): Hit | null => {
      for (const el of document.elementsFromPoint(x, y)) {
        const d = (el as HTMLElement).dataset?.drop; if (!d) continue;
        const kind = (el as HTMLElement).dataset.kind as Hit["kind"];
        if (kind === "grid") { const r = el.getBoundingClientRect(); const m = Math.round(((y - offY - r.top) / HOUR * 60) / SNAP) * SNAP; return { date: d, kind, t: toTime(Math.max(0, Math.min(24 * 60 - SNAP, m))) }; }
        return { date: d, kind };
      }
      return null;
    };
    const move = (m: PointerEvent) => {
      if (!on) {
        const dist = Math.hypot(m.clientX - sx, m.clientY - sy);
        if (touch) { if (dist > 10) stop(); return; }
        if (dist < 5) return;
        on = true;
      }
      last = find(m.clientX, m.clientY); setHit(last); setDrag({ key, name, x: m.clientX, y: m.clientY });
    };
    const block = (t: TouchEvent) => { if (on) t.preventDefault(); };
    const key_ = (k: KeyboardEvent) => { if (k.key === "Escape") { on = false; stop(); } };
    const up = () => { const h = last, was = on; stop(); if (was) { quiet.current = true; setTimeout(() => { quiet.current = false; }, 60); if (h) cb.current(key, h); } };
    function stop() {
      clearTimeout(timer);
      window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", stop);
      window.removeEventListener("touchmove", block); window.removeEventListener("keydown", key_);
      setDrag(null); setHit(null);
    }
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", stop);
    window.addEventListener("touchmove", block, { passive: false }); window.addEventListener("keydown", key_);
    if (touch) timer = window.setTimeout(() => { on = true; try { navigator.vibrate?.(8); } catch { /* no vibration */ } setDrag({ key, name, x: sx, y: sy }); }, 320);
  };
  return { drag, hit, quiet, begin };
}

/** Side by side columns for workouts whose times overlap. */
function lanes(xs: { key: string; s: number; en: number }[]) {
  const out = new Map<string, { lane: number; n: number }>();
  let cluster: typeof xs = [], end = 0;
  const flush = () => {
    const ends: number[] = [], ls = cluster.map((x) => { let l = ends.findIndex((e) => e <= x.s); if (l < 0) { l = ends.length; ends.push(x.en); } else ends[l] = x.en; return { x, l }; });
    for (const { x, l } of ls) out.set(x.key, { lane: l, n: ends.length });
    cluster = [];
  };
  for (const x of [...xs].sort((a, b) => a.s - b.s)) { if (cluster.length && x.s >= end) flush(); end = cluster.length ? Math.max(end, x.en) : x.en; cluster.push(x); }
  if (cluster.length) flush();
  return out;
}

const useWide = () => {
  const q = typeof matchMedia === "undefined" ? null : matchMedia("(min-width: 760px)");
  const [w, setW] = useState(!!q?.matches);
  useEffect(() => { if (!q) return; const on = () => setW(q.matches); q.addEventListener("change", on); return () => q.removeEventListener("change", on); }, [q]);
  return w;
};

/** The plan, your logged sessions and anything you added, on a calendar. Planned workouts can be moved, and sent to Google Calendar. */
export function CalendarView({ onAlternate }: { onAlternate?: () => void } = {}) {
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
  const wide = useWide();
  const mins = schedule.mins ?? 75;

  const days = view === "month" ? monthDays(cursor) : weekDays(cursor);
  const list = useMemo(() => entriesBetween(inp, days[0], days[days.length - 1]), [inp, days[0], days[days.length - 1]]); // eslint-disable-line react-hooks/exhaustive-deps
  const by = useMemo(() => byDate(list), [list]);
  const live = useMemo(() => (open ? entriesBetween(inp, "1900-01-01", "2999-12-31").find((e) => e.key === open) : undefined), [inp, open]);
  const month = cursor.slice(0, 7);
  const step = (n: number) => setCursor(view === "month" ? addMonths(cursor, n) : addDays(cursor, 7 * n));
  const title = view === "month" ? fmt(cursor, { month: "long", year: "numeric" }) : `${fmt(days[0], { day: "numeric", month: "short" })} - ${fmt(days[6], { day: "numeric", month: "short", year: "numeric" })}`;
  const rolling = !!meso && isRolling(meso);

  const dropOn = (key: string, h: Hit) => {
    const e = planned(inp).placed.find((x) => x.key === key);
    if (!e) return;
    const t = h.kind === "grid" ? h.t : h.kind === "allday" ? null : undefined;
    if (h.date === e.date && (t === undefined || t === (e.time ?? schedule.t ?? null))) return;
    saveSchedule(place(schedule, e, t === undefined ? { d: h.date } : { d: h.date, t }));
    say(`${e.name} moved to ${dayShort(h.date)}${t ? ` at ${t}` : ""}`);
  };
  const { drag, hit, quiet, begin: grab } = useCalDrag(dropOn);
  const grid = useRef<HTMLDivElement>(null);
  useEffect(() => { if (view === "week" && wide && grid.current) grid.current.scrollTop = 6.5 * HOUR; }, [view, wide, cursor]);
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
      <button key={e.key} className={wide ? "cal-item" : "cal-chip"} data-s={e.state} data-k={e.timed ? "timed" : undefined} data-drag={can || undefined} data-lift={drag?.key === e.key || undefined}
        onPointerDown={(ev) => { if (can) grab(ev, e.key, e.name, mins / 120 * HOUR); }} onContextMenu={(ev) => { if (can) ev.preventDefault(); }}
        aria-label={`${e.name}, ${STATE[e.state]}, ${dayLong(e.date)}`} onClick={(ev) => { ev.stopPropagation(); if (quiet.current) return; setSel(e.date); setOpen(e.key); }}>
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
      <div key={d} className={wide ? "cal-row" : "cal-day"} data-drop={d} data-kind="day" data-today={d === today || undefined} data-sel={(!wide && d === sel) || undefined} data-out={(!wide && d.slice(0, 7) !== month) || undefined} data-over={(drag && hit?.date === d) || undefined}
        {...(wide ? {} : { onClick: () => setSel(d) })}>
        {wide
          ? <><div className="cal-rowhead"><b>{fmt(d, { weekday: "short" })}</b><span className="num">{fmt(d, { day: "numeric", month: "short" })}</span>{d === today && <span className="pill acc">Today</span>}<button className="btn ghost icon sm" style={{ marginLeft: "auto" }} aria-label={`Add a workout on ${dayLong(d)}`} onClick={() => setAdding(d)}><Plus size={18} /></button></div>
            <div className="cal-items">{xs.map((e) => item(e, true))}{xs.length === 0 && <span className="faint xs">Nothing planned</span>}</div></>
          : <><button className="cal-num num" aria-pressed={d === sel} aria-label={`${dayLong(d)}${xs.length ? `, ${xs.length} ${xs.length === 1 ? "workout" : "workouts"}` : ""}`} onClick={() => setSel(d)}>{Number(d.slice(8))}</button><div className="cal-chips">{xs.slice(0, 3).map((e) => item(e, false))}{xs.length > 3 && <span className="faint xs">+{xs.length - 3}</span>}</div></>}
      </div>
    );
  };

  /** The week as hours down and days across, like Google Calendar. Drag a block to another day or time. */
  const weekGrid = () => {
    const at = (e: Entry) => (e.sessionId ? e.time : e.time ?? schedule.t) ?? undefined;
    const block = (e: Entry, l: { lane: number; n: number }) => {
      const s = toMin(at(e)!), len = Math.min(mins, 24 * 60 - s), can = !e.sessionId;
      return (
        <button key={e.key} className="cal-block" data-s={e.state} data-k={e.timed ? "timed" : undefined} data-drag={can || undefined} data-lift={drag?.key === e.key || undefined}
          style={{ top: s / 60 * HOUR, height: Math.max(22, len / 60 * HOUR - 2), left: `calc(${l.lane / l.n * 100}% + 1px)`, width: `calc(${100 / l.n}% - 3px)` }}
          onPointerDown={(ev) => { if (can) grab(ev, e.key, e.name, ev.clientY - (ev.currentTarget as HTMLElement).getBoundingClientRect().top); }} onContextMenu={(ev) => { if (can) ev.preventDefault(); }}
          aria-label={`${e.name}, ${STATE[e.state]}, ${dayLong(e.date)} at ${at(e)}`} onClick={(ev) => { ev.stopPropagation(); if (quiet.current) return; setSel(e.date); setOpen(e.key); }}>
          <b>{e.name}</b><span>{at(e)}{e.moved ? " · Moved" : ""}</span>
        </button>
      );
    };
    return (
      <div className="cal-wk" role="group" aria-label={title}>
        <div className="cal-wk-head">
          <span />
          {days.map((d) => <div key={d} data-today={d === today || undefined}><span className="faint xs">{fmt(d, { weekday: "short" })}</span><b className="num">{Number(d.slice(8))}</b><button className="btn ghost icon sm" aria-label={`Add a workout on ${dayLong(d)}`} onClick={() => setAdding(d)}><Plus size={16} /></button></div>)}
        </div>
        <div className="cal-wk-all">
          <span className="faint xs">No time</span>
          {days.map((d) => <div key={d} data-drop={d} data-kind="allday" data-over={(drag && hit?.kind === "allday" && hit.date === d) || undefined}>{(by.get(d) ?? []).filter((e) => !at(e)).map((e) => item(e, false))}</div>)}
        </div>
        <div className="cal-wk-body" ref={grid}>
          <div className="cal-wk-in" style={{ height: 24 * HOUR }}>
            <div className="cal-wk-hours">{Array.from({ length: 23 }, (_, i) => <span key={i} style={{ top: (i + 1) * HOUR }}>{toTime((i + 1) * 60)}</span>)}</div>
            {days.map((d) => {
              const xs = (by.get(d) ?? []).filter((e) => at(e));
              const lay = lanes(xs.map((e) => ({ key: e.key, s: toMin(at(e)!), en: Math.min(24 * 60, toMin(at(e)!) + Math.max(mins, 30)) })));
              const over = drag && hit?.kind === "grid" && hit.date === d ? hit : null;
              return (
                <div key={d} className="cal-wk-col" data-drop={d} data-kind="grid" data-today={d === today || undefined} data-over={over ? "1" : undefined} style={{ ["--hour" as string]: `${HOUR}px` }}>
                  {xs.map((e) => block(e, lay.get(e.key)!))}
                  {over && <div className="cal-prev" style={{ top: toMin(over.t!) / 60 * HOUR, height: Math.max(22, mins / 60 * HOUR - 2) }}><b>{drag!.name}</b><span>{over.t}</span></div>}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

  const selected = entriesBetween(inp, sel, sel);

  return (
    <div className="stack">
      {meso && <StartLine meso={meso} start={anchor!.date} set={anchor!.set} rolling={rolling} onAlternate={onAlternate} onEdit={() => setStarting(true)} onConfirm={() => { saveMeso({ ...meso, start: anchor!.date }); say("Start date saved"); }} />}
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
          <section className="panel stack" style={{ padding: 10 }} aria-label={dayLong(sel)}>
            <div className="row between"><h3 style={{ textTransform: "capitalize" }}>{dayLong(sel)}</h3><button className="btn sm" onClick={() => setAdding(sel)}><Plus size={16} /> Add a workout</button></div>
            {selected.length === 0 ? <p className="dim small">{sel < today ? "Nothing was logged on this day." : "Nothing planned. Add a workout or drag one here from another day."}</p> : <div className="stack" style={{ gap: 8 }}>{selected.map((e) => item(e, true))}</div>}
          </section>
        </>
        : wide ? weekGrid() : <div className="stack" style={{ gap: 8 }}>{days.map((d) => cell(d, true))}</div>}

      <p className="faint xs">{rolling ? `This program repeats every ${cycleOf(meso!)} days, so its sessions drift across the weekdays. ` : ""}Tap a workout to start it, move it, or add it to Google Calendar. Drag a planned workout to another {view === "week" && wide ? "day or time" : "day"}{" "}(on a phone, press and hold first).</p>
      {drag && <div className="cal-ghost" style={{ left: drag.x + 14, top: drag.y + 14 }}>{drag.name}{hit?.kind === "grid" && hit.t ? ` · ${hit.t}` : ""}</div>}
      <CalendarLink />

      {live && <WorkoutSheet e={live} inp={inp} onClose={() => setOpen(null)} onStart={() => begin(live)} />}
      {adding && <AddSheet date={adding} inp={inp} onClose={() => setAdding(null)} />}
      {starting && meso && <StartSheet start={anchor!.date} onClose={() => setStarting(false)} onSave={(d) => { saveMeso({ ...meso, start: d }); setStarting(false); say("Start date saved"); }} />}
    </div>
  );
}

function StartLine({ meso, start, set, rolling, onAlternate, onEdit, onConfirm }: { meso: { name: string; flexible?: boolean }; start: string; set: boolean; rolling: boolean; onAlternate?: () => void; onEdit: () => void; onConfirm: () => void }) {
  if (meso.flexible) return <p className="dim small">{meso.name} has no fixed weekdays, so nothing is placed for you. Add each workout to the day you will train it.</p>;
  if (!set) return (
    <section className="panel item" style={{ padding: 12, gap: 8, borderColor: "var(--accent)" }} role="status">
      <div style={{ flex: "1 1 220px" }}><b>Does week 1 start on {dayLong(start)}?</b><div className="dim small">That puts this week of {meso.name} on the calendar. {rolling ? "" : "Sessions go on their weekdays."}</div></div>
      <div className="row"><button className="btn sm" onClick={onEdit}>Pick another day</button><button className="btn sm primary" onClick={onConfirm}>Yes</button></div>
    </section>
  );
  return <div className="item" style={{ gap: 8 }}><span className="dim small">{meso.name}, week 1 starts {dayShort(start)}.</span><div className="row" style={{ gap: 4 }}><button className="btn ghost sm" onClick={onEdit}>Change</button>{onAlternate && <button className="btn sm" onClick={onAlternate}>Alternate weeks</button>}</div></div>;
}

function StartSheet({ start, onClose, onSave }: { start: string; onClose: () => void; onSave: (d: string) => void }) {
  const [d, setD] = useState(start);
  return (
    <Sheet title="Week 1 starts on" onClose={onClose}>
      <p className="dim small">The plan is laid out from this day. Workouts you moved by hand stay where you put them.</p>
      <div className="row wrap" style={{ gap: 6 }} role="group" aria-label="Recent days">
        {Array.from({ length: 8 }, (_, i) => { const day = addDays(todayISO(), -i); return <button key={day} className="btn sm" aria-pressed={d === day} onClick={() => setD(day)}>{i === 0 ? "Today" : i === 1 ? "Yesterday" : dayShort(day)}</button>; })}
      </div>
      <label className="field"><span>Or pick a date</span><input className="input" type="date" value={d} onChange={(e) => setD(e.target.value)} /></label>
      <p className="faint xs">{isDate(d) ? dayLong(d) : ""}</p>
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

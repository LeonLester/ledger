import { useState, type CSSProperties } from "react";
import { ProgramSwitcher } from "./ProgramSwitcher";
import { muscleColor } from "../lib/groups";
import { ChevronDown, ChevronLeft, ChevronRight, Check, Plus } from "lucide-react";
import { useStore } from "../store";
import { effectiveSessions, pumpLabels } from "../lib/progression";
import { SessionView } from "./SessionView";
import { Fold, ModeMenu, Seg, Sheet } from "./common";
import { TimedSession } from "./TimedSession";
import { PRESETS, blockSec, newBlock, spoken } from "../lib/timed";
import { installUpdate } from "../native";
import { CoachInbox } from "./CoachInbox";
import { DueReminders } from "./Reminders";
import { anchorOf, isRolling, planned as plannedOn, todayISO } from "../lib/calendar";
import { dayShort } from "../lib/calfmt";

export function Train() {
  const { update, openSession, settings, mesos, sessions, adjustments, split, feedback, muscleOf, setSettings, startSession, resolveFeedback, addExtraSession, addTimedSession, routines, schedule } = useStore();
  const [adding, setAdding] = useState<{ name: string; replaces: string; kind: "sets" | "timed"; pick: string } | null>(null);
  const [switching, setSwitching] = useState(false);
  if (openSession) return sessions.find((s) => s.id === openSession)?.kind === "timed" ? <TimedSession id={openSession} /> : <SessionView id={openSession} />;
  const meso = mesos.find((m) => m.id === settings.activeMeso);
  if (!meso) return null;
  const weeks = meso.weeks.map((w) => w.week);
  const week = settings.week;
  const weekSplit = meso.weeks.find((w) => w.week === week)?.split ?? split;
  const planned = effectiveSessions(meso, week, adjustments, muscleOf);
  const doneIds = new Set(sessions.filter((s) => s.status === "done").map((s) => s.id));
  const activeIds = new Set(sessions.filter((s) => s.status === "active").map((s) => s.id));
  const today = new Date().toLocaleDateString("en-US", { weekday: "long" });
  const flex = !!meso.flexible;
  const extras = sessions.filter((s) => s.extra && s.meso === meso.id && s.week === week);
  const replaced = new Set(extras.map((s) => s.replaces).filter(Boolean));
  // where the calendar puts each planned session this week
  const day = todayISO();
  const anchor = anchorOf(meso, settings.mesoStart, true, day, week);
  const slots = new Map(plannedOn({ meso, sessions, split, start: anchor.date, schedule, today: day }).placed.filter((e) => e.planId).map((e) => [e.planId!, e]));
  const idOf = (name: string) => `${meso.id}w${week}-${name}`;
  const todaySess = flex || isRolling(meso) ? undefined : weekSplit.find((s) => s.day === today)?.session;
  /** a moved session is today only on the day it was moved to. Otherwise today's weekday decides, or the calendar date when the plan has a start date. */
  const isToday = (name: string) => {
    const o = schedule.at[idOf(name)];
    if (o) return o.d === day;
    const byWeekday = !!todaySess && (name === todaySess || (todaySess === "Legs 1" && name === "Lower 1") || (todaySess === "Legs 2" && name === "Lower 2") || name.startsWith(todaySess + " "));
    return byWeekday || (anchor.set && slots.get(idOf(name))?.date === day);
  };
  const dateOf = (name: string) => { const e = slots.get(idOf(name)); return e && (anchor.set || schedule.at[idOf(name)]) ? dayShort(e.date) : ""; };
  const nextPlanned = planned.find((p) => !doneIds.has(idOf(p.name)) && !replaced.has(p.name))?.name;
  const nextUp = flex ? nextPlanned : undefined;
  /** with fixed weekdays, mark the first unlogged session too, unless today's session is still waiting and already says Today */
  const todayWaits = planned.some((p) => isToday(p.name) && !doneIds.has(idOf(p.name)));
  const markNext = flex ? nextUp : todayWaits ? undefined : nextPlanned;
  const suggestions = feedback.filter((f) => f.state === "pending" && f.delta != null && f.delta !== 0);
  const emph = (n: string) => flex ? undefined : weekSplit.find((s) => s.session === n || (n.startsWith("Lower") && s.session === n.replace("Lower", "Legs")))?.emphasis;

  return (
    <div className="stack-lg">
      <div className="page-head">
        <div><h1>{meso.name}</h1><button className="prog-chip" aria-label="Switch program" onClick={() => setSwitching(true)}><span>Week {week} of {weeks.length}{meso.deload !== false && week === weeks[weeks.length - 1] ? ", deload" : ""}{mesos.length > 1 ? `, ${mesos.length} programs` : ""}</span><ChevronDown size={16} aria-hidden="true" /></button></div>
        <ModeMenu value={settings.mode} onChange={(mode) => setSettings({ mode })} />
      </div>

      <DueReminders />
      <CoachInbox />

      {update?.available && (
        <section className="panel item" style={{ padding: 10 }} role="status">
          <div><b>Update ready</b><div className="dim small">Build {update.latest} is out. You have build {update.current}.</div></div>
          <div className="row"><button className="btn sm ghost" onClick={() => useStore.setState({ update: null })}>Later</button>
            <button className="btn sm primary" onClick={() => { useStore.getState().say("Downloading the update"); installUpdate(update.url).then((r) => r.needsPermission && useStore.getState().say("Allow installs from Ledger, then tap Download again")).catch(() => useStore.getState().say("Could not download the update. Try again when online.")); }}>Download</button></div>
        </section>
      )}

      <div className="weekbar">
        <button className="btn icon" aria-label="Previous week" disabled={week <= weeks[0]} onClick={() => setSettings({ week: week - 1 })}><ChevronLeft /></button>
        <div className="wk">Week {week}</div>
        <button className="btn icon" aria-label="Next week" disabled={week >= weeks[weeks.length - 1]} onClick={() => setSettings({ week: week + 1 })}><ChevronRight /></button>
      </div>

      {suggestions.length > 0 && (
        <Fold title="Next week's sets" hint={`${suggestions.length} suggestion${suggestions.length === 1 ? "" : "s"}: ${suggestions.slice(0, 3).map((f) => `${f.muscle} ${f.delta! > 0 ? "+" : ""}${f.delta}`).join(", ")}${suggestions.length > 3 ? ` and ${suggestions.length - 3} more` : ""}`}>
          <div className="list">
            {suggestions.map((f) => (
              <div key={f.id} className="item" style={{ padding: "8px 0" }}>
                <div>
                  <b>{f.muscle}</b> <span className={`pill ${f.delta! > 0 ? "ok" : "warn"}`}>{f.delta! > 0 ? "+" : ""}{f.delta} sets in week {f.week + 1}</span>
                  <div className="dim small">Pump {pumpLabels[f.pump].toLowerCase()}, soreness: {["never sore", "healed early", "healed just in time", "still sore"][f.soreness ?? 0]}</div>
                </div>
                <div className="row"><button className="btn sm ghost" onClick={() => resolveFeedback(f.id, false)}>Skip</button><button className="btn sm primary" onClick={() => resolveFeedback(f.id, true)}>Apply</button></div>
              </div>
            ))}
          </div>
          {suggestions.length > 1 && <div className="row" style={{ justifyContent: "flex-end" }}><button className="btn sm ghost" onClick={() => suggestions.forEach((f) => resolveFeedback(f.id, false))}>Skip all</button><button className="btn sm primary" onClick={() => suggestions.forEach((f) => resolveFeedback(f.id, true))}>Apply all</button></div>}
        </Fold>
      )}

      <section className="panel list" aria-label={`Sessions in week ${week}`}>
        {planned.map((p) => {
          const id = `${meso.id}w${week}-${p.name}`;
          const state = doneIds.has(id) ? "done" : activeIds.has(id) ? "active" : "todo";
          const sets = p.items.reduce((a, i) => a + i.sets, 0);
          const mus = [...new Set(p.items.map((i) => muscleOf(i.exercise)))].slice(0, 4);
          return (
            <button key={p.name} className="sess-row has-tile" onClick={() => startSession(week, p.name)}>
              <span className="sess-tile" aria-hidden="true">{mus.map((m) => <i key={m} style={{ "--mc": muscleColor(m) } as CSSProperties} />)}</span>
              <div>
                <div className="name">{p.name}</div>
                <div className="dim small">{p.items.length} exercises, {sets} sets{emph(p.name) ? `, focus: ${emph(p.name)}` : ""}{dateOf(p.name) ? `, ${dateOf(p.name)}` : ""}</div>
              </div>
              <div className="row">
                {isToday(p.name) && state !== "done" && <span className="pill solid">Today</span>}
                {p.name === markNext && state === "todo" && <span className="pill acc">Next up</span>}
                {state !== "done" && replaced.has(p.name) ? <span className="pill">Replaced</span> : state === "done" ? <span className="pill ok"><Check size={14} /> Logged</span> : state === "active" ? <span className="pill acc">In progress</span> : <span className="sess-state" aria-label="Not started" />}
              </div>
            </button>
          );
        })}
        {planned.length === 0 && <div className="empty">No sessions planned for this week.</div>}
        {extras.map((x) => (
          <button key={x.id} className="sess-row" onClick={() => useStore.setState({ openSession: x.id })}>
            <div><div className="name">{x.name}</div><div className="dim small">{x.kind === "timed" && x.blocks ? `${x.blocks.length} ${x.blocks.length === 1 ? "block" : "blocks"}, ${spoken(x.blocks.reduce((a, b) => a + blockSec(b), 0))}. ` : ""}Added by you{x.replaces ? `, instead of ${x.replaces}` : ", on top of the plan"}</div></div>
            {x.status === "done" ? <span className="pill ok"><Check size={14} /> Logged</span> : <span className="pill acc">In progress</span>}
          </button>
        ))}
      </section>
      <button className="btn" onClick={() => setAdding({ name: "", replaces: "", kind: "sets", pick: "" })}><Plus size={16} /> Add a different session</button>
      {adding && (
        <Sheet title="Add a session" onClose={() => setAdding(null)}>
          <Seg full value={adding.kind} onChange={(kind) => setAdding({ ...adding, kind })} label="Type of session" options={[{ v: "sets", label: "Lifting" }, { v: "timed", label: "Timed" }]} />
          {adding.kind === "sets"
            ? <p className="dim small">For a trip, a different gym or an unplanned day. You pick the exercises as you go.</p>
            : <>
              <p className="dim small">For cardio, mobility and intervals: blocks on a clock, with a tone at every change. Pick a starting point and change the times afterwards.</p>
              <div className="panel list" role="radiogroup" aria-label="Starting point">
                {[...routines.map((r) => ({ id: `r:${r.id}`, name: r.name, hint: `Your routine, ${r.blocks.length} ${r.blocks.length === 1 ? "block" : "blocks"}, ${spoken(r.blocks.reduce((a, b) => a + blockSec(b), 0))}` })), ...PRESETS.map((x) => ({ id: x.id, name: x.name, hint: x.hint }))].map((o) => (
                  <button key={o.id} role="radio" aria-checked={adding.pick === o.id} className="sess-row" onClick={() => setAdding({ ...adding, pick: o.id, name: adding.name || o.name })}>
                    <div><div className="name">{o.name}</div><div className="dim small">{o.hint}</div></div>
                    {adding.pick === o.id && <span className="pill acc"><Check size={14} /> Chosen</span>}
                  </button>
                ))}
              </div>
            </>}
          <label className="field"><span>Name</span><input className="input" autoFocus={adding.kind === "sets"} value={adding.name} placeholder={adding.kind === "sets" ? "Hotel gym" : "Hip mobility"} onChange={(e) => setAdding({ ...adding, name: e.target.value })} /></label>
          <label className="field"><span>Does it replace a planned session?</span>
            <select className="input" value={adding.replaces} onChange={(e) => setAdding({ ...adding, replaces: e.target.value })}>
              <option value="">No, it is on top of the plan</option>
              {planned.filter((p) => !doneIds.has(`${meso.id}w${week}-${p.name}`)).map((p) => <option key={p.name} value={p.name}>Replaces {p.name}</option>)}
            </select>
          </label>
          <button className="btn primary" disabled={adding.kind === "timed" && !adding.pick} onClick={() => {
            if (adding.kind === "sets") addExtraSession(week, adding.name, adding.replaces || undefined);
            else {
              const r = adding.pick.startsWith("r:") ? routines.find((x) => `r:${x.id}` === adding.pick) : undefined;
              const blocks = r ? r.blocks.map((b) => ({ ...b, id: newBlock().id })) : PRESETS.find((x) => x.id === adding.pick)?.blocks() ?? [];
              addTimedSession(week, adding.name, blocks, adding.replaces || undefined);
            }
            setAdding(null);
          }}>{adding.kind === "sets" ? "Start session" : "Create session"}</button>
        </Sheet>
      )}
      {flex && planned.length > 0 && !nextUp && week < weeks[weeks.length - 1] && <button className="btn primary" onClick={() => setSettings({ week: week + 1 })}>Week {week} is done. Go to week {week + 1}</button>}
      {switching && <ProgramSwitcher viewing={meso.id} onView={() => {}} onClose={() => setSwitching(false)} />}
      {flex && <p className="faint xs">No fixed weekdays: train the sessions in order, whenever you can. The next one is marked.</p>}
    </div>
  );
}

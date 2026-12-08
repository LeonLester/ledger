import { Suspense, lazy, useEffect, useRef, useState } from "react";
import { parseProgramFile } from "../lib/programFile";
import { ProgramPicker } from "./Programs";
import { useStore } from "../store";
import { mesoLabel } from "../lib/selectors";
import { effectiveSessions, pumpLabels } from "../lib/progression";
import { Seg, useView } from "./common";
import { MesoEditor, SplitEditor, evenSplit } from "./Builder";
import { LogSheet } from "./LogSheet";
import { SetsPlanner } from "./SetsPlanner";
import { muscleColor } from "../lib/groups";
import type { CSSProperties } from "react";
import { CoachInbox } from "./CoachInbox";
import type { SplitRow } from "../data/templates";
import { convertLayout, cycleOf, isRolling } from "../lib/calendar";

const CalendarView = lazy(() => import("./CalendarView").then((m) => ({ default: m.CalendarView })));

export function Plan() {
  const { mesos, settings, adjustments, muscleOf, setSettings, feedback, split: globalSplit, saveSplit, saveMeso, importProgram, say, sessions } = useStore();
  const [view, setView] = useView("plan", "plan", ["plan", "calendar", "sets", "sheet"] as const);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<SplitRow[] | null>(null);
  const [mesoId, setMesoId] = useState(settings.activeMeso);
  const [week, setWeek] = useState(settings.week);
  const [picking, setPicking] = useState(false);
  const importFile = useRef<HTMLInputElement>(null);
  useEffect(() => { setMesoId(settings.activeMeso); setWeek(settings.week); }, [settings.activeMeso]);
  const meso = mesos.find((m) => m.id === mesoId) ?? mesos[0];
  if (picking) return <div className="stack-lg"><div className="page-head"><div><h1>New program</h1><p className="sub">It becomes your active block. Earlier blocks and logs stay.</p></div><button className="btn ghost" onClick={() => setPicking(false)}>Cancel</button></div><ProgramPicker onDone={() => setPicking(false)} /></div>;
  if (!meso) return null;
  if (editing) return <div className="stack-lg"><div className="page-head"><div><h1>Edit sessions</h1><p className="sub">{meso.name}</p></div></div><MesoEditor meso={meso} week={week} onClose={() => setEditing(false)} /></div>;
  const nWeeks = meso.weeks.length;
  const lastDeload = meso.deload !== false && nWeeks > 2;
  /** Adds a week as a copy of the selected one (or the week before the deload when the deload is selected). It goes in ahead of the deload unless that week already has logs or feedback, which are tied to the week number. */
  const addWeek = () => {
    const src = meso.weeks.find((w) => w.week === week && !(lastDeload && w.week === nWeeks)) ?? meso.weeks[lastDeload ? nWeeks - 2 : nWeeks - 1];
    if (!src) return;
    const used = sessions.some((x) => x.meso === meso.id && x.week >= nWeeks) || adjustments.some((a) => a.meso === meso.id && a.week >= nWeeks) || feedback.some((f) => f.meso === meso.id && f.week >= nWeeks);
    const before = lastDeload && !used;
    const no = before ? nWeeks : nWeeks + 1;
    const copy = { ...JSON.parse(JSON.stringify(src)), week: no };
    const weeks = before ? [...meso.weeks.slice(0, nWeeks - 1), copy, { ...meso.weeks[nWeeks - 1], week: nWeeks + 1 }] : [...meso.weeks, copy];
    const at = no - 1, srcAt = src.week - 1;
    const volTargets = meso.volTargets ? Object.fromEntries(Object.entries(meso.volTargets).map(([m, v]) => { const a = v.slice(); while (a.length < nWeeks) a.push(null); a.splice(at, 0, a[srcAt] ?? null); return [m, a]; })) : undefined;
    saveMeso({ ...meso, weeks, ...(volTargets ? { volTargets } : {}) });
    if (before && settings.activeMeso === meso.id && settings.week === nWeeks) setSettings({ week: nWeeks + 1 });
    setWeek(no);
    say(before ? `Week ${no} added before the deload, a copy of week ${src.week}` : `Week ${no} added, a copy of week ${src.week}`);
  };
  const canDrop = nWeeks > 1 && !sessions.some((x) => x.meso === meso.id && x.week === nWeeks) && !adjustments.some((a) => a.meso === meso.id && a.week === nWeeks) && !feedback.some((f) => f.meso === meso.id && f.week === nWeeks);
  const dropWeek = () => {
    if (!confirm(`Remove week ${nWeeks} from ${meso.name}? Nothing is logged in it.`)) return;
    const volTargets = meso.volTargets ? Object.fromEntries(Object.entries(meso.volTargets).map(([m, v]) => [m, v.slice(0, nWeeks - 1)])) : undefined;
    saveMeso({ ...meso, weeks: meso.weeks.slice(0, -1), ...(volTargets ? { volTargets } : {}) });
    if (week === nWeeks) setWeek(nWeeks - 1);
    if (settings.activeMeso === meso.id && settings.week === nWeeks) setSettings({ week: nWeeks - 1 });
    say(`Week ${nWeeks} removed`);
  };
  const rolling = isRolling(meso);
  /** Changes how many days a program week has and rewrites the layout to match: the order of the days stays, a longer week gets rest days at the end. */
  const setCycle = (v: string) => {
    const to = v === "w" ? null : Number(v);
    const names = effectiveSessions(meso, week, adjustments, muscleOf).map((s) => s.name);
    const rows = convertLayout(globalSplit.some((r) => r.session !== "Rest") ? globalSplit : evenSplit(names), to);
    saveSplit(rows);
    const { cycle: _old, ...rest } = meso;
    saveMeso({ ...rest, ...(to ? { cycle: to } : {}), weeks: meso.weeks.map((w) => (w.split ? { ...w, split: convertLayout(w.split, to) } : w)) });
    say(to ? `A week is now ${to} days. Check the layout, then move days with Edit week.` : "Back to a calendar week");
  };
  const base = meso.weeks.find((w) => w.week === week);
  const own = base?.split;
  const split = own ?? globalSplit;
  const eff = effectiveSessions(meso, week, adjustments, muscleOf);
  const ledger = adjustments.filter((a) => a.meso === mesoId).sort((a, b) => a.week - b.week);
  return (
    <div className="stack-lg">
      <div className="page-head"><div><h1>Plan</h1><p className="sub">Your mesocycles, with feedback changes layered on top.</p></div><div className="row"><button className="btn" onClick={() => setEditing(true)}>Edit sessions</button><button className="btn" onClick={() => setPicking(true)}>New program</button><button className="btn" onClick={() => importFile.current?.click()}>Import program</button><input ref={importFile} type="file" accept="application/json" hidden onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; try { const id = await importProgram(parseProgramFile(await f.text())); setMesoId(id); setWeek(1); say("Program imported. Assign it from Coach."); } catch (err) { say((err as Error).message); } }} /></div></div>
      <CoachInbox />
      <Seg full value={view} onChange={setView} options={[{ v: "plan", label: "Plan" }, { v: "calendar", label: "Calendar" }, { v: "sets", label: "Sets" }, { v: "sheet", label: "Log sheet" }]} label="View" />
      {view === "calendar" ? <Suspense fallback={<p className="dim small" role="status">Loading</p>}><CalendarView /></Suspense> : <>
      <div className="row wrap">
        <Seg value={mesoId} onChange={(v) => { setMesoId(v); setWeek(1); }} options={mesos.map((m) => ({ v: m.id, label: mesoLabel(m.name) }))} label="Mesocycle" />
        <Seg value={week} onChange={setWeek} options={meso.weeks.map((w) => ({ v: w.week, label: `W${w.week}` }))} label="Week" />
        <button className="btn sm" onClick={addWeek}>Add week</button>
        {canDrop && <button className="btn sm ghost" onClick={dropWeek}>Remove last week</button>}
      </div>
      {mesoId !== settings.activeMeso && <div className="row"><span className="dim small">This is an earlier block.</span><button className="btn sm" onClick={() => setSettings({ activeMeso: mesoId, week })}>Make it active</button></div>}

      {view === "sheet" && <LogSheet mesoId={mesoId} />}
      {view === "sets" && <SetsPlanner meso={meso} />}
      {view === "plan" && eff.map((s) => {
        const sets = s.items.reduce((a, i) => a + i.sets, 0);
        const baseSets = base?.sessions.find((x) => x.name === s.name)?.items.reduce((a, i) => a + i.sets, 0) ?? sets;
        return (
          <section key={s.name} className="panel" style={{ padding: 16 }}>
            <div className="row between"><h2>{s.name}</h2><span className="pill">{sets} sets{sets !== baseSets ? ` (${sets > baseSets ? "+" : ""}${sets - baseSets})` : ""}</span></div>
            <table className="t"><thead><tr><th>Lift</th><th>Sets</th><th>Reps</th><th>RIR</th></tr></thead><tbody>
              {s.items.map((i, k) => {
                const b = base?.sessions.find((x) => x.name === s.name)?.items[k];
                const delta = b ? i.sets - b.sets : 0;
                return <tr key={i.letter + i.exercise}><td><div className="ex-cell" style={{ "--mc": muscleColor(muscleOf(i.exercise)) } as CSSProperties}><span><b>{i.letter}</b> {i.exercise}<div className="faint xs">{i.desc ?? muscleOf(i.exercise)}</div></span></div></td>
                  <td className="num">{i.sets}{delta !== 0 && <span className={`pill ${delta > 0 ? "ok" : "warn"}`} style={{ marginLeft: 8 }}>{delta > 0 ? "+" : ""}{delta}</span>}</td>
                  <td className="num">{i.repLo ?? "-"}{i.repHi && i.repHi !== i.repLo ? `-${i.repHi}` : ""}</td><td className="num">{i.rir ?? "-"}</td></tr>;
              })}
            </tbody></table>
          </section>
        );
      })}

      {view === "plan" && <section className="panel stack" style={{ padding: 16 }}>
        <h3>Feedback ledger</h3>
        {ledger.length === 0 ? <p className="dim">No set changes yet. Finish a session, rate pump and workload, then rate soreness next time you train the muscle.</p> :
          <table className="t"><thead><tr><th>Week</th><th>Muscle</th><th>Sets</th></tr></thead><tbody>{ledger.map((a) => <tr key={a.id}><td>W{a.week}</td><td>{a.muscle}</td><td className="num">{a.delta > 0 ? "+" : ""}{a.delta}</td></tr>)}</tbody></table>}
        <p className="faint xs">Pending ratings: {feedback.filter((f) => f.soreness == null).length}. Pump scale: {pumpLabels.join(", ")}.</p>
      </section>}

      {view === "plan" && meso.flexible && <section className="panel stack" style={{ padding: 16 }}>
        <h3>Schedule</h3>
        <p className="dim small">No fixed weekdays. Train the sessions in order, on any day, and the next one is marked in Train. Nothing is placed on the calendar for you.</p>
        <button className="btn sm" style={{ justifySelf: "start" }} onClick={() => { if (!globalSplit.some((r) => r.session !== "Rest")) saveSplit(evenSplit(eff.map((x) => x.name))); saveMeso({ ...meso, flexible: false }); say("Weekdays are on"); }}>Use fixed weekdays</button>
      </section>}

      {view === "plan" && !meso.flexible && <section className="panel stack" style={{ padding: 16 }}>
        <div className="row between"><h3>Weekly split{own ? `, week ${week}` : ""}</h3>
          {draft ? <div className="row"><button className="btn sm ghost" onClick={() => setDraft(null)}>Cancel</button><button className="btn sm primary" onClick={() => { if (own) saveMeso({ ...meso, weeks: meso.weeks.map((w) => (w.week === week ? { ...w, split: draft } : w)) }); else saveSplit(draft); setDraft(null); say("Weekly split saved"); }}>Save</button></div>
            : <div className="row"><button className="btn ghost sm" onClick={() => { saveMeso({ ...meso, flexible: true }); say("Weekdays are off"); }}>No fixed weekdays</button><button className="btn sm" onClick={() => setDraft(split.length ? split : [])}>Edit week</button></div>}</div>
        {!draft && <label className="field"><span>Length of a week</span>
          <select className="input" value={rolling ? String(cycleOf(meso)) : "w"} disabled={mesoId !== settings.activeMeso} onChange={(e) => setCycle(e.target.value)}>
            <option value="w">A calendar week, sessions on set weekdays</option>
            {Array.from({ length: 12 }, (_, i) => i + 3).map((n) => <option key={n} value={n}>{n === 7 ? "Every 7 days, not tied to weekdays" : `Every ${n} days, sessions in order`}</option>)}
          </select>
          <span className="faint xs">{mesoId !== settings.activeMeso ? "Make this block active to change it." : rolling ? `Week ${week + 1} starts the day after week ${week} ends, so the sessions drift across the weekdays. Move a day with Edit week.` : "Choose a longer or shorter week for a split that does not fit seven days, such as eight days of push, pull, legs and rest."}</span>
        </label>}
        {draft ? <SplitEditor split={draft} cycle={rolling ? cycleOf(meso) : null} sessions={eff.map((s) => s.name)} onChange={setDraft} />
          : <table className="t"><tbody>{split.map((d) => <tr key={d.day}><td>{d.day}</td><td><b>{d.session}</b></td><td className="dim">{d.emphasis}</td></tr>)}</tbody></table>}
      </section>}
      </>}
    </div>
  );
}

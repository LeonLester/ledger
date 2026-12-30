import { Suspense, lazy, useEffect, useRef, useState } from "react";
import { parseProgramFile } from "../lib/programFile";
import { ProgramPicker } from "./Programs";
import { useStore } from "../store";
import { mesoLabel } from "../lib/selectors";
import { effectiveSessions, pumpLabels } from "../lib/progression";
import { BookmarkPlus, ChevronDown, Copy, FileUp, FilePlus2, Pencil, Plus, Repeat, Trash2 } from "lucide-react";
import { ActionMenu, Fold, Sheet, Tabs, useView } from "./common";
import { MesoEditor, SplitEditor, SwapPair, evenSplit } from "./Builder";
import { alternateWeeks, baseLayout, sessionBases } from "../lib/expand";
import type { Meso } from "../types";
import { ProgramSwitcher } from "./ProgramSwitcher";
import { ProgramSettings } from "./ProgramSettings";
import { LogSheet } from "./LogSheet";
import { SetsPlanner } from "./SetsPlanner";
import { muscleColor } from "../lib/groups";
import type { CSSProperties } from "react";
import { CoachInbox } from "./CoachInbox";
import type { SplitRow } from "../data/templates";
import { convertLayout, cycleOf, isRolling } from "../lib/calendar";

const CalendarView = lazy(() => import("./CalendarView").then((m) => ({ default: m.CalendarView })));

/** Gives a running program a different weekday layout on odd and even weeks, from a week on. Logged weeks are only touched when nothing logged would be lost. */
function AlternateSheet({ meso, fallback, logged, onApply, onClose }: { meso: Meso; fallback: SplitRow[]; logged: (week: number) => boolean; onApply: (a: SplitRow[], b: SplitRow[], from: number) => void; onClose: () => void }) {
  const first = meso.weeks.find((w) => !logged(w.week))?.week ?? meso.weeks[meso.weeks.length - 1].week;
  const [from, setFrom] = useState(first);
  const ref = meso.weeks.find((w) => w.week === first) ?? meso.weeks[0];
  const start = baseLayout(ref.split ?? fallback, ref.sessions);
  const [a, setA] = useState<SplitRow[]>(start);
  const [b, setB] = useState<SplitRow[]>(start);
  const names = [...sessionBases(ref.sessions).items.keys()];
  const cycle = isRolling(meso) ? cycleOf(meso) : null;
  return (
    <Sheet title="Alternate the weeks" onClose={onClose}>
      <p className="dim small">Use one weekday layout on odd weeks and another on even weeks, for example upper body 1 first one week and upper body 2 first the next. A session on two days becomes "Name 1" and "Name 2".</p>
      <label className="field"><span>Start alternating from</span>
        <select className="input" value={from} onChange={(e) => setFrom(Number(e.target.value))}>{meso.weeks.map((w) => <option key={w.week} value={w.week}>Week {w.week}{logged(w.week) ? " (has logged sessions)" : ""}</option>)}</select></label>
      <h3>Odd weeks (1, 3, 5 ...)</h3>
      <SplitEditor split={a} cycle={cycle} sessions={names} onChange={setA} />
      <h3>Even weeks (2, 4, 6 ...)</h3>
      <SwapPair names={names} rows={b} onChange={setB} />
      <SplitEditor split={b} cycle={cycle} sessions={names} onChange={setB} />
      <p className="faint xs">Weeks before week {from} stay as they are. A week with logged sessions only changes days when it keeps the same sessions; otherwise it is left alone.</p>
      <div className="row"><button className="btn primary" onClick={() => onApply(a, b, from)}>Apply to weeks {from} to {meso.weeks[meso.weeks.length - 1].week}</button><button className="btn ghost" onClick={onClose}>Cancel</button></div>
    </Sheet>
  );
}

/** The weeks of a block as one strip, with a mark on the week you are in and a plus to add one. */
function WeekStrip({ weeks, week, now, onPick, onAdd }: { weeks: number[]; week: number; now: number | null; onPick: (w: number) => void; onAdd: () => void }) {
  return (
    <div className="weeks" role="group" aria-label="Week">
      {weeks.map((w) => <button key={w} className={`wk ${w === now ? "now" : ""}`} aria-pressed={w === week} aria-label={`Week ${w}${w === now ? ", current" : ""}`} onClick={() => onPick(w)}>W{w}</button>)}
      <button className="wk add" aria-label="Add a week" onClick={onAdd}><Plus size={16} /></button>
    </div>
  );
}

export function Plan() {
  const { mesos, settings, adjustments, muscleOf, setSettings, feedback, split: globalSplit, saveSplit, saveMeso, importProgram, say, sessions, duplicateProgram, saveAsTemplate } = useStore();
  const [view, setView] = useView("plan", "plan", ["plan", "calendar", "sets", "sheet"] as const);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<SplitRow[] | null>(null);
  const [mesoId, setMesoId] = useState(settings.activeMeso);
  const [week, setWeek] = useState(settings.week);
  const [picking, setPicking] = useState(false);
  const importFile = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [alternating, setAlternating] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [naming, setNaming] = useState<string | null>(null);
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
  /** Stops the block after the current week (or the last week with logs): the unlogged weeks after it are cut. With `deload` a lighter week (half the sets, more reps in reserve) is added as the new final week. */
  const stopHere = (deload: boolean) => {
    const cur = mesoId === settings.activeMeso ? settings.week : week;
    const logged = Math.max(0, ...sessions.filter((x) => x.meso === meso.id).map((x) => x.week), ...adjustments.filter((a) => a.meso === meso.id).map((a) => a.week), ...feedback.filter((f) => f.meso === meso.id).map((f) => f.week));
    const keep = Math.min(nWeeks, Math.max(cur, logged));
    const src = meso.weeks.find((w) => w.week === cur) ?? meso.weeks[keep - 1];
    if (!src) return;
    if (!deload && keep >= nWeeks) { say("Nothing to cut: this is already the last week"); return; }
    if (!confirm(deload ? `Finish ${meso.name} after week ${keep} with a deload week? Unlogged weeks after it are removed.` : `End ${meso.name} after week ${keep}? Unlogged weeks after it are removed.`)) return;
    const kept = meso.weeks.slice(0, keep);
    let weeks = kept, total = keep;
    if (deload) {
      const light = { ...JSON.parse(JSON.stringify(src)), week: keep + 1 } as typeof src;
      light.sessions = light.sessions.map((sn) => ({ ...sn, items: sn.items.map((it) => ({ ...it, sets: Math.max(1, Math.ceil(it.sets / 2)), rir: Math.max(it.rir ?? 0, 3) + 1 })) }));
      weeks = [...kept, light]; total = keep + 1;
    }
    const volTargets = meso.volTargets ? Object.fromEntries(Object.entries(meso.volTargets).map(([m, v]) => { const a = v.slice(0, total); while (a.length < total) a.push(deload ? (v[(src.week - 1)] ?? null) : null); return [m, a]; })) : undefined;
    saveMeso({ ...meso, weeks, deload: deload || meso.deload === false ? deload : meso.deload, ...(volTargets ? { volTargets } : {}) });
    if (settings.activeMeso === meso.id && settings.week > total) setSettings({ week: total });
    setWeek(Math.min(week, total));
    say(deload ? `Deload added as week ${total}. The weeks after it are gone.` : `Block ends after week ${total}`);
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
      <div className="page-head plan-head"><div><h1>Plan</h1><button className="prog-chip" aria-label="Switch program" onClick={() => setSwitching(true)}><span>{mesoLabel(meso.name)}, week {week} of {nWeeks}</span><ChevronDown size={16} aria-hidden="true" /></button></div>
        <div className="row"><button className="btn" onClick={() => setEditing(true)}><Pencil size={16} /> Edit sessions</button>
          <ActionMenu label="More plan actions" items={[
            ...(!meso.flexible ? [{ label: "Alternate weeks", icon: <Repeat size={16} />, onClick: () => setAlternating(true) }] : []),
            { label: "Switch program", icon: <Repeat size={16} />, onClick: () => setSwitching(true) },
            { label: "Duplicate program", icon: <Copy size={16} />, onClick: () => { void duplicateProgram(meso.id).then(() => setPicking(false)); } },
            { label: "Save as template", icon: <BookmarkPlus size={16} />, onClick: () => setNaming(meso.name) },
            { label: "New program", icon: <FilePlus2 size={16} />, onClick: () => setPicking(true) },
            { label: "Import program", icon: <FileUp size={16} />, onClick: () => importFile.current?.click() },
            { label: "Deload now", icon: <Repeat size={16} />, onClick: () => stopHere(true) },
            { label: "End program here", icon: <Trash2 size={16} />, danger: true, onClick: () => stopHere(false) },
            ...(canDrop ? [{ label: `Remove week ${nWeeks}`, icon: <Trash2 size={16} />, danger: true, onClick: dropWeek }] : []),
          ]} />
          <input ref={importFile} type="file" accept="application/json" hidden onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; try { const id = await importProgram(parseProgramFile(await f.text())); setMesoId(id); setWeek(1); say("Program imported. Assign it from Coach."); } catch (err) { say((err as Error).message); } }} /></div></div>
      <CoachInbox />
      <Tabs value={view} onChange={setView} options={[{ v: "plan", label: "Plan" }, { v: "calendar", label: "Calendar" }, { v: "sets", label: "Sets" }, { v: "sheet", label: "Log sheet" }]} label="View" />
      {view === "calendar" ? <Suspense fallback={<p className="dim small" role="status">Loading</p>}><CalendarView onAlternate={meso.flexible ? undefined : () => setAlternating(true)} /></Suspense> : <>
      <div className="plan-bar">
        <WeekStrip weeks={meso.weeks.map((w) => w.week)} week={week} now={mesoId === settings.activeMeso ? settings.week : null} onPick={setWeek} onAdd={addWeek} />
      </div>
      {mesoId !== settings.activeMeso && <div className="item"><span className="dim small">This is an earlier block.</span><button className="btn sm" onClick={() => setSettings({ activeMeso: mesoId, week })}>Make it active</button></div>}

      {view === "sheet" && <LogSheet mesoId={mesoId} />}
      {view === "sets" && <SetsPlanner meso={meso} />}
      {view === "plan" && <div className="plan-list" key={`${mesoId}-${week}`}>{eff.map((s, n) => {
        const sets = s.items.reduce((a, i) => a + i.sets, 0);
        const baseSets = base?.sessions.find((x) => x.name === s.name)?.items.reduce((a, i) => a + i.sets, 0) ?? sets;
        const isOpen = open[s.name] ?? n === 0;
        const muscles = [...new Set(s.items.map((i) => muscleOf(i.exercise)))];
        return (
          <section key={s.name} className="panel plan-s" style={{ "--n": n } as CSSProperties}>
            <button className="plan-s-head" aria-expanded={isOpen} onClick={() => setOpen({ ...open, [s.name]: !isOpen })}>
              <span className="plan-s-title"><b>{s.name}</b>
                <span className="plan-s-meta faint xs">{muscles.slice(0, 3).map((m) => <span key={m} className="plan-m"><i className="sw" style={{ "--mc": muscleColor(m) } as CSSProperties} />{m}</span>)}{muscles.length > 3 ? <span>+{muscles.length - 3}</span> : null}</span></span>
              <span className="pill num">{sets} sets{sets !== baseSets ? ` (${sets > baseSets ? "+" : ""}${sets - baseSets})` : ""}</span>
              <ChevronDown size={18} aria-hidden="true" />
            </button>
            <div className="plan-s-body" data-open={isOpen}><div>
              <ul className="plan-ex">
                {s.items.map((i, k) => {
                  const b = base?.sessions.find((x) => x.name === s.name)?.items[k];
                  const delta = b ? i.sets - b.sets : 0;
                  const reps = `${i.repLo ?? "-"}${i.repHi && i.repHi !== i.repLo ? `-${i.repHi}` : ""}`;
                  return <li key={i.letter + i.exercise} style={{ "--k": k } as CSSProperties}>
                    <span className="letter">{i.letter}</span>
                    <span className="plan-ex-name"><b>{i.exercise}</b><span className="faint xs">{i.desc ?? muscleOf(i.exercise)}</span></span>
                    <span className="plan-ex-rx num"><b>{i.sets} x {reps}</b>{delta !== 0 && <span className={`pill ${delta > 0 ? "ok" : "warn"}`}>{delta > 0 ? "+" : ""}{delta}</span>}<span className="faint xs">RIR {i.rir ?? "-"}{i.pause ? `, ${i.pause} s pause` : ""}</span></span>
                  </li>;
                })}
              </ul>
            </div></div>
          </section>
        );
      })}</div>}

      {view === "plan" && <Fold title="Program settings" hint="Progression, start date, RIR types, myo-reps"><ProgramSettings /></Fold>}

      {view === "plan" && <Fold title="Feedback ledger" hint={ledger.length ? `${ledger.length} set change${ledger.length === 1 ? "" : "s"}` : "No set changes yet"}>
        {ledger.length === 0 ? <p className="dim">No set changes yet. Finish a session, rate pump and workload, then rate soreness next time you train the muscle.</p> :
          <table className="t"><thead><tr><th>Week</th><th>Muscle</th><th>Sets</th></tr></thead><tbody>{ledger.map((a) => <tr key={a.id}><td>W{a.week}</td><td>{a.muscle}</td><td className="num">{a.delta > 0 ? "+" : ""}{a.delta}</td></tr>)}</tbody></table>}
        <p className="faint xs">Pending ratings: {feedback.filter((f) => f.soreness == null).length}. Pump scale: {pumpLabels.join(", ")}.</p>
      </Fold>}

      {view === "plan" && meso.flexible && <Fold title="Schedule" hint="No fixed weekdays">
        <p className="dim small">No fixed weekdays. Train the sessions in order, on any day, and the next one is marked in Train. Nothing is placed on the calendar for you.</p>
        <button className="btn sm" style={{ justifySelf: "start" }} onClick={() => { if (!globalSplit.some((r) => r.session !== "Rest")) saveSplit(evenSplit(eff.map((x) => x.name))); saveMeso({ ...meso, flexible: false }); say("Weekdays are on"); }}>Use fixed weekdays</button>
      </Fold>}

      {view === "plan" && !meso.flexible && <Fold title={`Weekly split${own ? `, week ${week}` : ""}`} hint={rolling ? `Every ${cycleOf(meso)} days` : "Sessions on set weekdays"}>
        <div className="row" style={{ justifyContent: "flex-end" }}>
          {draft ? <div className="row"><button className="btn sm ghost" onClick={() => setDraft(null)}>Cancel</button><button className="btn sm primary" onClick={() => { if (own) saveMeso({ ...meso, weeks: meso.weeks.map((w) => (w.week === week ? { ...w, split: draft } : w)) }); else saveSplit(draft); setDraft(null); say("Weekly split saved"); }}>Save</button></div>
            : <div className="row"><button className="btn ghost sm" onClick={() => setAlternating(true)}>Alternate weeks</button><button className="btn ghost sm" onClick={() => { saveMeso({ ...meso, flexible: true }); say("Weekdays are off"); }}>No fixed weekdays</button><button className="btn sm" onClick={() => setDraft(split.length ? split : [])}>Edit week</button></div>}</div>
        {!draft && <label className="field"><span>Length of a week</span>
          <select className="input" value={rolling ? String(cycleOf(meso)) : "w"} disabled={mesoId !== settings.activeMeso} onChange={(e) => setCycle(e.target.value)}>
            <option value="w">A calendar week, sessions on set weekdays</option>
            {Array.from({ length: 12 }, (_, i) => i + 3).map((n) => <option key={n} value={n}>{n === 7 ? "Every 7 days, not tied to weekdays" : `Every ${n} days, sessions in order`}</option>)}
          </select>
          <span className="faint xs">{mesoId !== settings.activeMeso ? "Make this block active to change it." : rolling ? `Week ${week + 1} starts the day after week ${week} ends, so the sessions drift across the weekdays. Move a day with Edit week.` : "Choose a longer or shorter week for a split that does not fit seven days, such as eight days of push, pull, legs and rest."}</span>
        </label>}
        {draft ? <SplitEditor split={draft} cycle={rolling ? cycleOf(meso) : null} sessions={eff.map((s) => s.name)} onChange={setDraft} />
          : <table className="t"><tbody>{split.map((d, k) => <tr key={`${d.day}-${k}`}><td>{split[k - 1]?.day === d.day ? "" : d.day}</td><td><b>{d.session}</b></td><td className="dim">{d.emphasis}</td></tr>)}</tbody></table>}
      </Fold>}
      </>}
      {naming !== null && <Sheet title="Save as template" onClose={() => setNaming(null)}>
        <div className="stack">
          <p className="dim small">Keeps the weeks, sessions, sets, reps and weekday layout, without any logs or dates. Start a new program from it in New program, Mine.</p>
          <label className="field"><span>Template name</span><input className="input" autoFocus value={naming} maxLength={60} onChange={(e) => setNaming(e.target.value)} /></label>
          <button className="btn primary" disabled={!naming.trim()} onClick={() => { saveAsTemplate(meso.id, naming); setNaming(null); }}>Save template</button>
        </div></Sheet>}
      {switching && <ProgramSwitcher viewing={mesoId} onView={(id, w) => { setMesoId(id); setWeek(w); }} onNew={() => setPicking(true)} onImport={() => importFile.current?.click()} onClose={() => setSwitching(false)} />}
      {alternating && <AlternateSheet meso={meso} fallback={globalSplit} logged={(w) => sessions.some((x) => x.meso === meso.id && x.week === w)} onClose={() => setAlternating(false)}
        onApply={(a, b, from) => {
          const r = alternateWeeks(meso.weeks, a, b, from, (w) => sessions.some((x) => x.meso === meso.id && x.week === w));
          saveMeso({ ...meso, weeks: r.weeks });
          setAlternating(false);
          say(`Alternating from week ${from}: ${r.changed.length} week${r.changed.length === 1 ? "" : "s"} changed${r.kept.length ? `. Weeks ${r.kept.join(", ")} kept, because changing them would lose logged sessions` : ""}`);
        }} />}
    </div>
  );
}

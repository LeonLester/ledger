import { useMemo, useState } from "react";
import { Play, Timer } from "lucide-react";
import type { ExTimer, PlanItem } from "../types";
import type { MobMode } from "../lib/mobility";
import { newBlock, pnfSteps, spoken, stepsSec } from "../lib/timed";
import { IntBox, Seg, Sheet, TimeBox } from "./common";
import { Runner, StepsEditor, tally } from "./TimedSession";

/** Whole length of one run: get ready, then every round of every step. */
export const timerSec = (t: ExTimer) => t.prep + t.rounds * stepsSec(t.steps);
export const startTimer = (): ExTimer => ({ prep: 5, rounds: 3, steps: pnfSteps() });

/** Edit the timed steps of one exercise. It can be kept for this session or for every time the exercise is logged. */
export function TimerSheet({ name, current, hasDefault, plan, onSave, onRemove, onClose }: {
  name: string; current: ExTimer | undefined; hasDefault: boolean; /** editing the plan row: one Save button, no session choice */ plan?: boolean;
  onSave: (t: ExTimer, always: boolean) => void; onRemove: () => void; onClose: () => void;
}) {
  const [t, setT] = useState<ExTimer>(current ?? startTimer());
  const clean = (): ExTimer => ({ ...t, steps: t.steps.filter((s) => s.sec > 0).map((s) => ({ ...s, label: s.label.trim() || "Step", cue: s.cue?.trim() || undefined })) });
  return (
    <Sheet title={`Timed steps: ${name}`} onClose={onClose}>
      <StepsEditor steps={t.steps} onChange={(steps) => setT({ ...t, steps })} />
      <div className="row" style={{ flexWrap: "nowrap", alignItems: "end" }}>
        <label className="field" style={{ flex: 1 }}><span>Rounds</span><IntBox label="Rounds" min={1} max={99} value={t.rounds} onCommit={(n) => n != null && setT({ ...t, rounds: n })} /></label>
        <label className="field" style={{ flex: 1 }}><span>Get ready (min:sec)</span><TimeBox label="Get ready time" value={t.prep} onCommit={(prep) => setT({ ...t, prep })} /></label>
      </div>
      <p className="faint xs">{t.rounds} {t.rounds === 1 ? "round" : "rounds"} of {spoken(stepsSec(t.steps))}, {spoken(timerSec(t))} in all.</p>
      {plan ? <button className="btn primary" onClick={() => onSave(clean(), false)}>Save</button> : <>
        <button className="btn primary" onClick={() => onSave(clean(), true)}>Use every time</button>
        <button className="btn" onClick={() => onSave(clean(), false)}>Only this session</button></>}
      {(current || hasDefault) && <button className="btn ghost act-remove" onClick={onRemove}>Remove the timer</button>}
    </Sheet>
  );
}

/** Full-screen run of an exercise's timer. Reports the seconds and whole rounds done. */
export function TimerRun({ name, timer, onEnd }: { name: string; timer: ExTimer; onEnd: (r: { sec: number; rounds: number; whole: boolean }) => void }) {
  const blocks = useMemo(() => [newBlock({ name, prep: timer.prep, rounds: timer.rounds, steps: timer.steps })], [name, timer]);
  const which = useMemo(() => [0], []);
  return <Runner blocks={blocks} which={which} onEnd={(t, whole) => { const r = t.get(0); onEnd({ sec: Math.round(r?.sec ?? 0), rounds: r?.rounds ?? 0, whole }); }} />;
}

/** A button for the plan editors: sets or clears the timed steps of one plan row. */
export function PlanTimer({ name, value, onChange }: { name: string; value: ExTimer | undefined; onChange: (t: ExTimer | undefined) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="btn sm" aria-pressed={!!value} onClick={() => setOpen(true)}><Timer size={16} /> {value ? `Timed steps: ${value.rounds} x ${value.steps.length}` : "Add timed steps"}</button>
      {open && <TimerSheet plan name={name || "Exercise"} current={value} hasDefault={false} onClose={() => setOpen(false)} onSave={(t) => { onChange(t); setOpen(false); }} onRemove={() => { onChange(undefined); setOpen(false); }} />}
    </>
  );
}

export function TimerButton({ timer, onStart, onEdit }: { timer: ExTimer; onStart: () => void; onEdit: () => void }) {
  return (
    <div className="target row between" style={{ flexWrap: "nowrap", gap: 8 }}>
      <button className="btn sm ghost" style={{ textAlign: "left" }} onClick={onEdit} aria-label="Edit timed steps"><span className="faint">{timer.rounds} x {timer.steps.map((s) => s.sec).join("/")} s, {timer.steps.map((s) => s.label).join(", ")}</span></button>
      <button className="btn sm primary" onClick={onStart}><Play size={16} /> Start timer</button>
    </div>
  );
}

/** Strength or mobility for one plan row. */
export function KindSwitch({ name, item, onPatch }: { name: string; item: PlanItem; onPatch: (p: Partial<PlanItem>) => void }) {
  return <Seg value={item.kind === "mobility" ? "mobility" : "strength"} label={`Type of ${name || "exercise"}`} onChange={(v) => onPatch(v === "mobility" ? { kind: "mobility", mob: item.mob ?? (item.timer ? "steps" : "reps"), rir: null, rirType: undefined } : { kind: "strength", mob: undefined, hold: undefined })}
    options={[{ v: "strength" as const, label: "Strength" }, { v: "mobility" as const, label: "Mobility" }]} />;
}

/** How a mobility row is prescribed: a hold, timed steps, or reps with a pause at the end. No load, no effort rating. */
export function MobilityFields({ name, item, onPatch }: { name: string; item: PlanItem; onPatch: (p: Partial<PlanItem>) => void }) {
  const mode: MobMode = item.mob ?? (item.timer ? "steps" : item.hold ? "hold" : "reps");
  return (
    <div className="stack" style={{ gap: 8, gridColumn: "1 / -1", flex: "1 1 100%" }}>
      <Seg full value={mode} label={`How ${name || "this exercise"} is prescribed`} onChange={(v: MobMode) => onPatch({ mob: v })}
        options={[{ v: "hold" as const, label: "Duration" }, { v: "steps" as const, label: "Timed steps" }, { v: "reps" as const, label: "Reps and pause" }]} />
      <label className="row small" style={{ gap: 8 }}><input type="checkbox" checked={!!item.uni} onChange={(e) => onPatch({ uni: e.target.checked || undefined })} />One side at a time (left and right)</label>
      {mode === "hold" && <label className="field" style={{ maxWidth: 160 }}><span className="xs">Hold each set (min:sec)</span><TimeBox label={`Hold time of ${name}`} min={1} value={item.hold ?? 30} onCommit={(hold) => onPatch({ hold })} /></label>}
      {mode === "steps" && <div><PlanTimer name={name} value={item.timer} onChange={(timer) => onPatch({ timer })} /></div>}
      {mode === "reps" && (
        <div className="row" style={{ gap: 8, alignItems: "end", flexWrap: "wrap" }}>
          <label className="field" style={{ width: 54 }}><span className="xs">Reps</span><IntBox label={`Reps of ${name}`} empty min={0} max={200} value={item.repLo} onCommit={(n) => onPatch({ repLo: n, repHi: n })} /></label>
          <label className="field" style={{ width: 90 }}><span className="xs">Pause at the end (s)</span><IntBox label={`Pause in seconds of ${name}`} empty min={1} max={30} value={item.pause ?? null} onCommit={(n) => onPatch({ pause: n ?? undefined })} /></label>
        </div>
      )}
    </div>
  );
}

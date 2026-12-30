import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowUp, Copy, Maximize2, Minimize2, Pause, Pencil, Play, Plus, SkipForward, Square, Trash2 } from "lucide-react";
import { useStore } from "../store";
import type { TimedBlock, TimedStep } from "../types";
import { beep, buzz, primeAlarm, ringNow } from "../native";
import { blockSec, clock, newBlock, phaseAt, phases, pnfSteps, spoken, stepsSec } from "../lib/timed";
import { ALL_METRICS, CARDIO_MODES, METRICS, lastResult, modeOf, paceOf, resultLine, speedOf, type BlockResult, type MetricKey } from "../lib/cardio";
import { DecBox, IntBox, Seg, Sheet, TimeBox } from "./common";

type Tally = Map<number, { sec: number; rounds: number }>;

/** Seconds and rounds done in each block after `elapsed` seconds of the run. Getting ready does not count. */
export function tally(list: ReturnType<typeof phases>, elapsed: number): Tally {
  const m: Tally = new Map();
  for (const p of list) {
    if (p.kind === "prep") continue;
    const done = Math.min(Math.max(elapsed - p.at, 0), p.sec);
    if (done <= 0) continue;
    const t = m.get(p.block) ?? { sec: 0, rounds: 0 };
    t.sec += done; if (p.endsRound && elapsed >= p.at + p.sec) t.rounds++;
    m.set(p.block, t);
  }
  return m;
}

/** The steps of one round, in order. Each has a name, a length, a hint about what to do and whether it is an effort or a pause. */
export function StepsEditor({ steps, onChange }: { steps: TimedStep[]; onChange: (s: TimedStep[]) => void }) {
  const set = (i: number, p: Partial<TimedStep>) => onChange(steps.map((s, k) => (k === i ? { ...s, ...p } : s)));
  const move = (i: number, d: number) => { const j = i + d; if (j < 0 || j >= steps.length) return; const a = steps.slice(); [a[i], a[j]] = [a[j], a[i]]; onChange(a); };
  return (
    <div className="stack" style={{ gap: 8 }} aria-label="Steps of one round">
      <p className="dim small">Each round goes through these steps in order. Name what the person does, how long, and a short hint that shows while it runs.</p>
      {steps.map((s, i) => (
        <div key={i} className="panel step-card">
          <div className="row" style={{ flexWrap: "nowrap", gap: 8 }}>
            <span className="letter" aria-hidden="true">{i + 1}</span>
            <input className="input" aria-label={`Step ${i + 1} name`} value={s.label} placeholder="Push against the stretch" onChange={(e) => set(i, { label: e.target.value })} />
            <div style={{ width: 84, flex: "none" }}><TimeBox label={`Step ${i + 1} length`} min={1} value={s.sec} onCommit={(sec) => set(i, { sec })} /></div>
          </div>
          <input className="input" aria-label={`Step ${i + 1} hint`} value={s.cue ?? ""} placeholder="What to do: press into the wall, keep breathing" onChange={(e) => set(i, { cue: e.target.value })} />
          <div className="row between" style={{ flexWrap: "nowrap" }}>
            <label className="row small" style={{ gap: 8 }}><input type="checkbox" checked={!!s.rest} onChange={(e) => set(i, { rest: e.target.checked || undefined })} />A pause (calm colour)</label>
            <span className="row" style={{ gap: 2 }}>
              <button className="btn ghost icon sm" aria-label={`Move step ${i + 1} up`} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp size={16} /></button>
              <button className="btn ghost icon sm" aria-label={`Move step ${i + 1} down`} disabled={i === steps.length - 1} onClick={() => move(i, 1)}><ArrowDown size={16} /></button>
              <button className="btn ghost icon sm act-remove" aria-label={`Remove step ${i + 1}`} disabled={steps.length <= 1} onClick={() => onChange(steps.filter((_, k) => k !== i))}><Trash2 size={16} /></button>
            </span>
          </div>
        </div>
      ))}
      <div className="row wrap"><button className="btn sm" onClick={() => onChange([...steps, { label: "", sec: 10 }])}><Plus size={16} /> Add step</button>
        <button className="btn ghost sm" onClick={() => onChange(pnfSteps())}>Reset to PNF</button></div>
    </div>
  );
}

function BlockEditor({ block, onSave, onClose }: { block: TimedBlock; onSave: (b: TimedBlock) => void; onClose: () => void }) {
  const [b, setB] = useState(block);
  const put = (p: Partial<TimedBlock>) => setB({ ...b, ...p });
  return (
    <Sheet title="Block" onClose={onClose}>
      <label className="field"><span>Name</span><input className="input" autoFocus value={b.name} placeholder="Hamstring stretch" onChange={(e) => put({ name: e.target.value })} /></label>
      <label className="field"><span>Type</span>
        <select className="input" value={b.mode ?? ""} onChange={(e) => put({ mode: e.target.value || undefined })}>
          <option value="">Not cardio (stretching, holds, other)</option>
          {CARDIO_MODES.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
        <span className="faint xs">Cardio types offer speed, incline, watts, heart rate and RPE when you log the result.</span>
      </label>
      <div className="field"><span>Each round is</span>
        <Seg full label="Round type" value={b.steps ? "steps" : "simple"} onChange={(v) => put(v === "steps" ? { steps: b.steps?.length ? b.steps : pnfSteps() } : { steps: undefined })}
          options={[{ v: "simple" as const, label: "Work and rest" }, { v: "steps" as const, label: "My own steps" }]} />
      </div>
      {b.steps ? <StepsEditor steps={b.steps} onChange={(steps) => put({ steps })} /> : (
      <div className="row" style={{ flexWrap: "nowrap", alignItems: "end" }}>
        <label className="field" style={{ flex: 1 }}><span>Work (min:sec)</span><TimeBox label="Work time" min={1} value={b.work} onCommit={(work) => put({ work })} /></label>
        <label className="field" style={{ flex: 1 }}><span>Rest (min:sec)</span><TimeBox label="Rest time" value={b.rest} onCommit={(rest) => put({ rest })} /></label>
      </div>
      )}
      <div className="row" style={{ flexWrap: "nowrap", alignItems: "end" }}>
        <label className="field" style={{ flex: 1 }}><span>Rounds</span><IntBox label="Rounds" min={1} max={99} value={b.rounds} onCommit={(n) => n != null && put({ rounds: n })} /></label>
        <label className="field" style={{ flex: 1 }}><span>Get ready (min:sec)</span><TimeBox label="Get ready time" value={b.prep} onCommit={(prep) => put({ prep })} /></label>
      </div>
      {!b.steps && (
      <div className="row" style={{ flexWrap: "nowrap" }}>
        <label className="field" style={{ flex: 1 }}><span>Work is called</span><input className="input" value={b.workLabel ?? ""} placeholder="Work" onChange={(e) => put({ workLabel: e.target.value })} /></label>
        <label className="field" style={{ flex: 1 }}><span>Rest is called</span><input className="input" value={b.restLabel ?? ""} placeholder="Rest" onChange={(e) => put({ restLabel: e.target.value })} /></label>
      </div>
      )}
      <label className="field"><span>Note</span><input className="input" value={b.note ?? ""} placeholder="Push the heel down, breathe out on the relax" onChange={(e) => put({ note: e.target.value })} /></label>
      <p className="faint xs">This block takes {spoken(blockSec(b))}: {b.rounds} {b.rounds === 1 ? "round" : "rounds"} of {b.steps?.length ? `${b.steps.length} steps, ${spoken(stepsSec(b.steps))}` : spoken(b.work)}{!b.steps && b.rest && b.rounds > 1 ? `, ${spoken(b.rest)} between` : ""}.</p>
      <button className="btn primary" onClick={() => { onSave({ ...b, steps: b.steps?.filter((s) => s.sec > 0).map((s) => ({ ...s, label: s.label.trim() || "Step", cue: s.cue?.trim() || undefined })), name: b.name.trim() || "Block", workLabel: b.workLabel?.trim() || undefined, restLabel: b.restLabel?.trim() || undefined, note: b.note?.trim() || undefined }); onClose(); }}>Save block</button>
    </Sheet>
  );
}

/** The big clock. It works out where it is from the start time, so a locked screen or a busy phone never makes it drift. */
export function Runner({ blocks, which, onEnd }: { blocks: TimedBlock[]; which: number[]; onEnd: (t: Tally, whole: boolean) => void }) {
  const list = useMemo(() => phases(blocks, which), [blocks, which]);
  const total = list.length ? list[list.length - 1].at + list[list.length - 1].sec : 0;
  const t0 = useRef(Date.now()), paused = useRef(0), skew = useRef(0);
  const [pauseAt, setPauseAt] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const ended = useRef(false);
  /** focus: only the step, the clock and the hint; the browser bars go too when the screen allows it */
  const [focus, setFocus] = useState(false);
  const setFocusOn = (on: boolean) => {
    setFocus(on);
    try { if (on) void document.documentElement.requestFullscreen?.(); else if (document.fullscreenElement) void document.exitFullscreen(); } catch { /* not allowed here */ }
  };
  useEffect(() => { const h = () => { if (!document.fullscreenElement) setFocus(false); }; document.addEventListener("fullscreenchange", h); return () => { document.removeEventListener("fullscreenchange", h); if (document.fullscreenElement) void document.exitFullscreen().catch(() => {}); }; }, []);
  useEffect(() => { void primeAlarm(); const t = setInterval(() => setNow(Date.now()), 200); return () => clearInterval(t); }, []);
  useEffect(() => {
    let lock: { release(): Promise<void> } | null = null;
    const get = async () => { try { lock = (await (navigator as unknown as { wakeLock?: { request(k: string): Promise<{ release(): Promise<void> }> } }).wakeLock?.request("screen")) ?? null; } catch { /* not allowed */ } };
    void get();
    const vis = () => { if (document.visibilityState === "visible") void get(); };
    document.addEventListener("visibilitychange", vis);
    return () => { document.removeEventListener("visibilitychange", vis); void lock?.release(); };
  }, []);
  const elapsed = ((pauseAt ?? now) - t0.current - paused.current) / 1000 + skew.current;
  const cur = phaseAt(list, elapsed);
  const idx = cur ? cur.i : list.length;
  const whole = cur ? Math.ceil(cur.left) : 0;

  // a tone at every change, short ticks for the last three seconds
  const lastIdx = useRef(-1);
  useEffect(() => {
    if (idx === lastIdx.current) return;
    const first = lastIdx.current === -1; lastIdx.current = idx;
    const p = list[idx];
    if (!p) return;
    if (!first || p.kind !== "prep") { beep(p.kind === "work" ? 1050 : p.kind === "rest" ? 600 : 800, p.kind === "work" ? 320 : 220); buzz(p.kind === "work" ? [200, 80, 200] : 160); }
  }, [idx, list]);
  const lastTick = useRef(0);
  useEffect(() => {
    if (!cur || pauseAt != null) return;
    if (whole <= 3 && whole >= 1 && whole !== lastTick.current && cur.p.sec > 4) { lastTick.current = whole; beep(700, 90); }
    if (whole > 3) lastTick.current = 0;
  }, [whole, cur, pauseAt]);
  useEffect(() => {
    if (!cur && !ended.current) { ended.current = true; ringNow(); onEnd(tally(list, total), true); }
  }, [cur, list, total, onEnd]);

  if (!cur) return null;
  const { p } = cur;
  const b = blocks[p.block];
  const nextP = list[idx + 1];
  const inBlock = list.filter((x) => x.block === p.block);
  const blockLen = inBlock.reduce((a, x) => a + x.sec, 0), blockAt = inBlock[0].at;
  const toggle = () => {
    if (pauseAt == null) setPauseAt(Date.now()); else { paused.current += Date.now() - pauseAt; setPauseAt(null); setNow(Date.now()); }
  };
  const stop = () => { ended.current = true; onEnd(tally(list, elapsed), false); };
  return (
    <div className={`run ${p.kind} ${focus ? "focus" : ""}`} role="dialog" aria-modal="true" aria-label="Timer">
      <div className="run-top"><div><div className="run-block">{b.name}</div><div className="run-meta">{p.kind === "prep" ? "Starting soon" : `Round ${p.round} of ${p.rounds}`}{which.length > 1 ? `, block ${which.indexOf(p.block) + 1} of ${which.length}` : ""}</div></div>
        <div className="row" style={{ gap: 8 }}>
          <button className="btn" aria-label="Focus on the timer, full screen" onClick={() => setFocusOn(true)}><Maximize2 size={16} /> Focus</button>
          <button className="btn" onClick={stop}><Square size={16} /> End</button></div></div>
      {focus && <button className="btn ghost icon run-exit" aria-label="Leave focus" onClick={() => setFocusOn(false)}><Minimize2 size={20} /></button>}
      <div className="run-mid" role="timer" aria-live="off">
        {p.names && p.kind !== "prep" && <ol className="run-steps" aria-label={`Step ${p.step} of ${p.steps}`}>{p.names.map((n, k) => <li key={k} className={k + 1 < (p.step ?? 0) ? "done" : k + 1 === p.step ? "now" : ""}><i aria-hidden="true" /><span>{n}</span></li>)}</ol>}
        {p.step && p.kind !== "prep" && <div className="run-meta">Step {p.step} of {p.steps}{focus ? `, round ${p.round} of ${p.rounds}` : ""}</div>}
        <div className="run-phase">{p.label}</div>
        <div className="run-clock num">{clock(cur.left)}</div>
        {p.cue && <div className="run-cue">{p.cue}</div>}
        {b.note && p.kind !== "prep" && !p.cue && <div className="run-note">{b.note}</div>}
      </div>
      <div className="run-bot">
        <div className="run-next">{nextP ? <>Next: {nextP.kind === "prep" ? `${blocks[nextP.block].name}, get ready` : nextP.label} for {spoken(nextP.sec)}</> : "Last one"}</div>
        <div className="run-bar" aria-hidden="true"><i style={{ width: `${Math.min(100, ((elapsed - blockAt) / blockLen) * 100)}%` }} /></div>
        <div className="run-left faint xs num">{clock(Math.max(0, total - elapsed))} left in total</div>
        <div className="row" style={{ gap: 12, flexWrap: "nowrap" }}>
          <button className="btn big" style={{ flex: 1 }} onClick={toggle}>{pauseAt == null ? <><Pause size={22} /> Pause</> : <><Play size={22} /> Resume</>}</button>
          <button className="btn big" aria-label="Skip to the next part" onClick={() => { skew.current += cur.left; setNow(Date.now()); }}><SkipForward size={22} /></button>
        </div>
      </div>
    </div>
  );
}

/** The numbers for a finished block: time, then the ones that fit the machine, then a fold-out for the rest. */
function ResultFields({ b, last, onPatch }: { b: TimedBlock & { result: BlockResult }; last: BlockResult | null; onPatch: (p: Partial<BlockResult>) => void }) {
  const r = b.result;
  const mode = modeOf(b.mode);
  const main: MetricKey[] = mode ? mode.metrics : ["km", "bpm"];
  const rest = ALL_METRICS.filter((k) => !main.includes(k));
  const filledRest = rest.some((k) => r[k] != null);
  const [more, setMore] = useState(filledRest);
  const field = (k: MetricKey) => {
    const m = METRICS[k];
    return (
      <label key={k} className="field"><span className="xs">{m.label}{m.unit ? ` (${m.unit})` : ""}</span>
        {m.int
          ? <IntBox label={`${b.name} ${m.label}`} empty min={m.min} max={m.max} value={r[k] ?? null} onCommit={(n) => onPatch({ [k]: n ?? undefined })} />
          : <DecBox label={`${b.name} ${m.label}`} empty min={m.min} max={m.max} value={r[k] ?? null} onCommit={(n) => onPatch({ [k]: n ?? undefined })} />}
      </label>
    );
  };
  const sp = speedOf(r), pace = paceOf(r);
  return (
    <div className="stack" style={{ gap: 8 }}>
      <div className="dim small num">{resultLine(r)}{pace ? `, ${pace}` : ""}</div>
      <div className="cardio-grid">
        <label className="field"><span className="xs">Duration (min:sec)</span><TimeBox label={`${b.name} duration`} min={1} value={r.sec} onCommit={(sec) => onPatch({ sec })} /></label>
        {main.map(field)}
      </div>
      {sp != null && r.speed == null && <div className="faint xs num">Speed {sp.toFixed(1)} km/h from distance and time. Type a speed above to use your own.</div>}
      {rest.length > 0 && (more
        ? <div className="cardio-grid">{rest.map(field)}</div>
        : <button className="btn ghost sm" style={{ justifySelf: "start" }} onClick={() => setMore(true)}>More numbers</button>)}
      {last && <div className="faint xs num">Last time: {resultLine(last)}</div>}
    </div>
  );
}

/** A cardio, mobility or interval session: a list of blocks, each run on the clock. */
export function TimedSession({ id }: { id: string }) {
  const st = useStore();
  const { sessions, closeSession, setBlocks, routines, saveRoutines, say } = st;
  const sess = sessions.find((s) => s.id === id);
  const [edit, setEdit] = useState<TimedBlock | null>(null);
  const [run, setRun] = useState<number[] | null>(null);
  const [saving, setSaving] = useState<string | null>(null);
  const before = useMemo(() => sessions.filter((x) => x.id !== id && x.kind === "timed" && x.blocks && (x.started ?? 0) < (sess?.started ?? Infinity)).flatMap((x) => (x.blocks ?? []).map((block) => ({ block, at: x.started ?? 0 }))), [sessions, id, sess?.started]);
  if (!sess || !sess.blocks) return null;
  const blocks = sess.blocks;
  const readOnly = sess.status === "done";
  const planned = blocks.reduce((a, b) => a + blockSec(b), 0);
  const worked = blocks.reduce((a, b) => a + (b.result?.sec ?? 0), 0);
  const todo = blocks.map((b, i) => (b.result ? -1 : i)).filter((i) => i >= 0);
  const put = (next: TimedBlock[]) => setBlocks(id, next);
  const save = (b: TimedBlock) => put(blocks.some((x) => x.id === b.id) ? blocks.map((x) => (x.id === b.id ? b : x)) : [...blocks, b]);
  const finishRun = (t: Tally, whole: boolean) => {
    const at = Date.now();
    const which = run ?? [];
    put(blocks.map((b, i) => { const r = t.get(i); return which.includes(i) && r && r.sec > 0 ? { ...b, result: { ...b.result, sec: Math.round(r.sec), rounds: r.rounds, at } } : b; }));
    setRun(null);
    say(whole ? "Done. Nice work." : "Stopped. What you did is saved.");
  };
  const patchResult = (i: number, p: Partial<BlockResult>) => put(blocks.map((b, k) => (k === i && b.result ? { ...b, result: { ...b.result, ...p } } : b)));
  const mark = (i: number) => put(blocks.map((b, k) => (k === i ? { ...b, result: b.result ? undefined : { sec: blockSec(b) - b.prep, rounds: b.rounds, at: Date.now() } } : b)));
  const describe = (b: TimedBlock) => b.steps?.length ? `${b.steps.map((s) => `${s.label || "Step"} ${spoken(s.sec)}`).join(", ")}, ${b.rounds} ${b.rounds === 1 ? "round" : "rounds"}` : b.rounds === 1 && !b.rest ? spoken(b.work) : `${spoken(b.work)}${b.workLabel ? ` ${b.workLabel.toLowerCase()}` : ""}${b.rest ? `, ${spoken(b.rest)}${b.restLabel ? ` ${b.restLabel.toLowerCase()}` : " rest"}` : ""}, ${b.rounds} ${b.rounds === 1 ? "round" : "rounds"}`;

  return (
    <div>
      <header className="top">
        <button className="btn ghost icon" onClick={closeSession} aria-label="Back to sessions"><ArrowLeft /></button>
        <div><h2 style={{ lineHeight: 1 }}>{sess.name}</h2><div className="dim small num">{blocks.length} {blocks.length === 1 ? "block" : "blocks"}, {spoken(planned)}{worked ? `, ${spoken(worked)} done` : ""}</div></div>
        {readOnly ? <button className="btn" onClick={() => st.reopenSession(id)}>Edit</button> : <button className="btn primary" onClick={() => st.finishSession(id, {})}>Finish</button>}
      </header>

      {!readOnly && blocks.length > 0 && (
        <button className="btn primary big" style={{ width: "100%", marginBottom: 16 }} onClick={() => setRun(todo.length ? todo : blocks.map((_, i) => i))}>
          <Play size={22} /> {todo.length && todo.length < blocks.length ? `Run the ${todo.length} left` : blocks.length > 1 ? "Run all blocks" : "Start"}
        </button>
      )}

      <section className="stack" aria-label="Blocks">
        {blocks.map((b, i) => (
          <div key={b.id} className="panel stack" style={{ padding: 16, gap: 8 }}>
            <div className="row between" style={{ flexWrap: "nowrap", alignItems: "start", gap: 8 }}>
              <div style={{ minWidth: 0 }}><div className="name">{b.name}</div><div className="dim small">{describe(b)}</div><div className="faint xs num">{spoken(blockSec(b))} in all</div>{b.note && <div className="dim small" style={{ marginTop: 4 }}>{b.note}</div>}</div>
              {b.result ? <span className="pill ok">Done</span> : null}
            </div>
            {b.result && <ResultFields b={b as TimedBlock & { result: BlockResult }} last={b.mode ? lastResult(before, b) : null} onPatch={(p) => patchResult(i, p)} />}
            {!readOnly && (
              <div className="row" style={{ gap: 4, flexWrap: "nowrap" }}>
                <button className="btn sm" onClick={() => setRun([i])}><Play size={16} /> Run</button>
                <button className="btn sm ghost" onClick={() => mark(i)}>{b.result ? "Undo done" : "Done"}</button>
                <button className="btn sm ghost icon" aria-label={`Edit ${b.name}`} onClick={() => setEdit(b)}><Pencil size={16} /></button>
                <button className="btn sm ghost icon" aria-label={`Copy ${b.name}`} onClick={() => put([...blocks.slice(0, i + 1), { ...b, id: newBlock().id, name: `${b.name} copy`, result: undefined }, ...blocks.slice(i + 1)])}><Copy size={16} /></button>
                <button className="btn sm ghost icon act-remove" aria-label={`Remove ${b.name}`} onClick={() => confirm(`Remove ${b.name}?`) && put(blocks.filter((x) => x.id !== b.id))}><Trash2 size={16} /></button>
              </div>
            )}
          </div>
        ))}
        {blocks.length === 0 && <p className="dim small">No blocks yet. Add one to build the session.</p>}
      </section>

      {!readOnly && (
        <div className="stack" style={{ marginTop: 16 }}>
          <button className="btn" onClick={() => setEdit(newBlock({ name: `Block ${blocks.length + 1}`, ...(blocks.length ? { work: blocks[blocks.length - 1].work, rest: blocks[blocks.length - 1].rest, rounds: blocks[blocks.length - 1].rounds, workLabel: blocks[blocks.length - 1].workLabel, restLabel: blocks[blocks.length - 1].restLabel } : {}) }))}><Plus size={16} /> Add a block</button>
          {blocks.length > 0 && <button className="btn ghost" onClick={() => setSaving(sess.name)}>Save these blocks as a routine</button>}
        </div>
      )}
      {readOnly && <div className="row" style={{ marginTop: 16 }}><button className="btn danger" onClick={() => confirm("Delete this session?") && st.deleteSession(id)}>Delete session</button></div>}

      {edit && <BlockEditor block={edit} onSave={save} onClose={() => setEdit(null)} />}
      {run && <Runner blocks={blocks} which={run} onEnd={finishRun} />}
      {saving != null && (
        <Sheet title="Save as a routine" onClose={() => setSaving(null)}>
          <p className="dim small">Start it again any time from Add a different session. It syncs with your account.</p>
          <label className="field"><span>Name</span><input className="input" autoFocus value={saving} onChange={(e) => setSaving(e.target.value)} /></label>
          <button className="btn primary" disabled={!saving.trim()} onClick={() => { saveRoutines([...routines.filter((r) => r.name !== saving.trim()), { id: `r${Date.now().toString(36)}`, name: saving.trim(), blocks: blocks.map((b) => ({ ...b, result: undefined })) }]); setSaving(null); say("Routine saved"); }}>Save routine</button>
        </Sheet>
      )}
    </div>
  );
}

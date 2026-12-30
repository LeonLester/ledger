import { HeartRateChip } from "./HeartRate";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Equal, GripVertical, ArrowLeft, Disc3, Flame, Link2, Layers, Zap, Plus, Minus, Repeat, ArrowUpDown, ArrowUp, ArrowDown, ChevronUp, ChevronDown, ChevronsDownUp, ChevronsUpDown, ArrowLeftRight, MoreHorizontal, SkipForward, StickyNote, Ruler, Trash2, Unlink2, Video, Timer, Cog, PlayCircle } from "lucide-react";
import { muscleColor, roundOrder, runs } from "../lib/groups";
import { PR_LABEL, sessionPrs } from "../lib/pr";
import { summarize } from "../lib/lever";
import { extraLoad, pickVariant, r1, resFit, trueRes, variantOf, weightFor, withVariant } from "../lib/mech";
import { useStore } from "../store";
import { useSync } from "../sync";
import { useShowAdvanced } from "../lib/mode";
import { bestE1rm, defaultIncrement, fmtW, isMyo, PLATE_COLORS, plateLoad, settleSides, warmFirst, warmups, working, workedSets } from "../lib/math";
import { effectiveSessions, feedbackDelta, pumpLabels, sorenessLabels, suggestTarget, workloadLabels } from "../lib/progression";
import { exHistory, lastLog, parseReps, repsText, restFor, setsSummary, sortSessions } from "../lib/selectors";
import { clock as clockSec } from "../lib/timed";
import { SessionComments } from "./CoachInbox";
import { FormVideos } from "./FormVideos";
import { FormBeforeSession } from "./Reminders";
import { hostOf, openLink } from "../lib/links";
import type { ExLog, SetLog } from "../types";
import { Fold, IntBox, Seg, Sheet, TimeBox, lazyPart } from "./common";
import { openLearn } from "../lib/learnNav";
import { isMobility, mobLine, mobMode, mobTimer } from "../lib/mobility";
import { useAllMuscles } from "./useAllMuscles";

const TechSheet = lazyPart(() => import("./Technique").then((m) => m.TechSheet));
const LeverSheet = lazyPart(() => import("./Lever").then((m) => m.LeverSheet));
const MachineSheet = lazyPart(() => import("./Machines").then((m) => m.MachineSheet));
const TimerSheet = lazyPart(() => import("./ExTimer").then((m) => m.TimerSheet));
const TimerRun = lazyPart(() => import("./ExTimer").then((m) => m.TimerRun));
const TimerButton = lazyPart(() => import("./ExTimer").then((m) => m.TimerButton));
const ExerciseEditor = lazyPart(() => import("./Library").then((m) => m.ExerciseEditor));

const clock = (ms: number) => { const t = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60; return `${h ? `${h}:${String(m).padStart(2, "0")}` : m}:${String(s).padStart(2, "0")}`; };

function RepsCell({ s, placeholder, onChange }: { s: SetLog; placeholder: string; onChange: (v: { reps: number | null; myo?: number[] }) => void }) {
  const [t, setT] = useState(repsText(s));
  useEffect(() => { setT(repsText(s)); }, [s.reps, s.myo.join()]);
  return <input className="cell" inputMode="numeric" aria-label="Reps" placeholder={placeholder} value={t}
    onChange={(e) => { setT(e.target.value); const p = parseReps(e.target.value); if (p) onChange(e.target.value.includes("+") || e.target.value === "" ? p : { reps: p.reps }); }} />;
}

/** Weight with a local text state, so a minus sign or a trailing decimal point survives typing. Negative weights are for assistance. */
function WeightCell({ value, placeholder, label, text, onChange }: { value: number | null; placeholder: string; label: string; text: boolean; onChange: (v: number | null) => void }) {
  const [t, setT] = useState(value == null ? "" : String(value));
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { if (document.activeElement !== ref.current && (t === "" ? null : Number(t.replace(",", "."))) !== value) setT(value == null ? "" : String(value)); /* eslint-disable-next-line */ }, [value]);
  return <input ref={ref} className="cell" inputMode={text ? "text" : "decimal"} aria-label={label} placeholder={placeholder} value={t}
    onChange={(e) => { const v = e.target.value; if (!/^-?\d*[.,]?\d*$/.test(v)) return; setT(v); const n = Number(v.replace(",", ".")); onChange(v === "" ? null : Number.isFinite(n) && !/^-?[.,]?$/.test(v) ? n : value); }} />;
}

function EffCell({ rir, rpe, placeholder, label, tone, onChange }: { rir: number | null | undefined; rpe: boolean; placeholder: string; label: string; tone?: string; onChange: (v: number | null) => void }) {
  const show = rir == null ? "" : String(rpe ? 10 - rir : rir);
  const parse = (t: string) => (t === "" ? null : rpe ? 10 - Number(t) : Number(t));
  const [t, setT] = useState(show);
  useEffect(() => { if (parse(t) !== (rir ?? null)) setT(show); /* eslint-disable-next-line */ }, [rir, rpe]);
  return <input className={`cell ${tone ?? ""}`} inputMode="decimal" aria-label={label} placeholder={placeholder} value={t}
    onChange={(e) => { const v = e.target.value.replace(",", "."); setT(v); if (v === "" || (/^\d+(\.\d?)?$/.test(v) && !v.endsWith("."))) onChange(parse(v)); }} />;
}

/** Names the icon buttons on each exercise once, so a new user does not have to guess. Dismissed for good with one tap. */
function ToolLegend() {
  const [gone, setGone] = useState(() => { try { return localStorage.getItem("ledger.toolhint2") === "1"; } catch { return false; } });
  if (gone) return null;
  const items = [[Flame, "Warm-up sets"], [Disc3, "Plate calculator"], [Repeat, "Swap exercise"], [StickyNote, "Note"], [MoreHorizontal, "Skip, one side at a time, order, rest, machine, remove"]] as const;
  return (
    <div className="tool-legend" role="note">
      <ul>{items.map(([Icon, label]) => <li key={label}><Icon size={16} aria-hidden="true" />{label}</li>)}</ul>
      <button className="btn sm ghost" onClick={() => { try { localStorage.setItem("ledger.toolhint2", "1"); } catch { /* storage blocked */ } setGone(true); }}>Got it</button>
    </div>
  );
}

export function SessionView({ id }: { id: string }) {
  const st = useStore();
  const showAdv = useShowAdvanced(useSync((s) => s.user));
  const { sessions, settings, mesos, adjustments, library, feedback, muscleOf, closeSession, updateEx, toggleSet, bodyweight, split } = st;
  const sess = sessions.find((s) => s.id === id);
  const [menu, setMenu] = useState<{ i: number; kind: "warm" | "plates" | "note" | "swap" | "tech" | "lever" | "rest" | "machine" | "form" | "timer" | "more" } | null>(null);
  const [running, setRunning] = useState<number | null>(null);
  const [finishing, setFinishing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [linkNew, setLinkNew] = useState(false);
  const [sessionNote, setSessionNote] = useState(false);
  const [sessionRest, setSessionRest] = useState(false);
  const [ordering, setOrdering] = useState(false);
  /** exercises folded or opened by hand; the rest follow the starting state below */
  const [fold, setFold] = useState<Record<string, boolean>>({});
  const base = useRef<Record<string, boolean> | null>(null);
  const [now, setNow] = useState(Date.now());
  const live = sess?.status === "active" && !!sess.started;
  useEffect(() => { if (!live) return; const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, [live]);
  const [q, setQ] = useState("");
  const [creating, setCreating] = useState<{ kind: "add" | "swap"; i: number; name: string } | null>(null);
  const allMuscles = useAllMuscles();
  const forms = useSync((s) => s.forms);
  const meso = mesos.find((m) => m.id === sess?.meso);
  const plan = useMemo(() => (meso && sess ? effectiveSessions(meso, sess.week, adjustments, muscleOf).find((p) => p.name === sess.name) : undefined), [meso, sess?.week, sess?.name, adjustments]);
  const prs = useMemo(() => (sess ? sessionPrs(sess, sessions, bodyweight, { mesoStart: settings.mesoStart, split }, sess.status === "active") : []), [sess, sessions, bodyweight]);
  if (!sess) return null;
  const rpeMode = settings.effort === "rpe";
  const muscles = [...new Set(sess.exercises.filter((e) => !e.skipped).map((e) => muscleOf(e.exercise)))];
  const needSoreness = settings.mode === "sheet" ? [] : feedback.filter((f) => f.soreness == null && muscles.includes(f.muscle) && f.sessionId !== sess.id);
  const total = sess.exercises.reduce((a, e) => a + (e.skipped ? 0 : working(e.sets).length), 0);
  const done = sess.exercises.reduce((a, e) => a + (e.skipped ? 0 : working(e.sets).filter((s) => s.done).length), 0);
  const readOnly = sess.status === "done";
  const grp = runs(sess.exercises);
  // when the session opens, only the exercise you are on is open, and a finished session is all folded
  if (!base.current) { const cur = sess.exercises.findIndex((e) => !e.skipped && working(e.sets).some((s) => !s.done)); base.current = Object.fromEntries(sess.exercises.map((e, i) => [e.letter + e.exercise, readOnly || i !== cur])); }
  const exKey = (e: ExLog) => e.letter + e.exercise;
  const isShut = (e: ExLog) => !!e.skipped || (fold[exKey(e)] ?? base.current![exKey(e)] ?? false);
  const allShut = sess.exercises.every(isShut);
  const foldAll = (shut: boolean) => setFold(Object.fromEntries(sess.exercises.map((e) => [exKey(e), shut])));
  /** the order a superset is done in: its steps by round, and the first set not ticked yet */
  const flowOf = (gi: number) => {
    const from = gi - grp[gi].pos, mem = sess.exercises.slice(from, from + grp[gi].size);
    const steps = roundOrder(mem.map((m) => (m.skipped ? 0 : m.sets.length))).map((o) => ({ ...o, ex: from + o.m }));
    return { steps, next: steps.find((o) => !sess.exercises[o.ex].sets[o.set]?.done) ?? null, rounds: Math.max(...mem.map((m) => m.sets.length)) };
  };

  /** weights that give the same true resistance after the load maths change, or null when neither side has any */
  const converter = (from: ReturnType<typeof resFit>, to: ReturnType<typeof resFit>, xOld: number, xNew: number, inc: number) =>
    (w: number | null) => (w == null || (!from && !to) ? null : (() => { const r = from ? trueRes(from, w, xOld) : w; const n = to ? weightFor(to, r, xNew) : r; return Math.round(n / inc) * inc; })());
  const swapTo = (i: number, name: string) => {
    const lib = useStore.getState().library; const d = lib[name]; const lg = lastLog(name, sessions, sess);
    const variant = pickVariant(d, lg, settings.gym);
    const oldEx = sess.exercises[i], xOld = extraLoad(oldEx), xNew = extraLoad({ ...st.extrasOf(name, variant), unit: d?.unit ?? "kg" });
    const from = resFit(withVariant(lib[oldEx.exercise], oldEx.variant), xOld), to = resFit(withVariant(d, variant), xNew), inc = d?.increment ?? 2.5;
    // keep the same true resistance when either machine has its mechanical advantage set
    const match = converter(from, to, xOld, xNew, inc);
    const matched = (from || to) && sess.exercises[i].sets.some((s) => s.weight != null);
    updateEx(id, i, (x) => ({ ...x, variant, setup: undefined, bwf: undefined, base: undefined, bw: undefined, ...st.extrasOf(name, variant), exercise: name, uni: d?.uni || undefined, unit: d?.unit ?? x.unit, sets: working(x.sets).map((s) => ({ ...s, weight: matched ? match(s.weight) : lg ? working(lg.sets)[0]?.weight ?? null : null, reps: null, myo: [], sides: undefined, first: undefined, done: false })) }));
    if (matched) st.say("Weights matched to the same true resistance");
    setMenu(null); setQ("");
  };
  /** switch the machine under one exercise: the load maths change, and logged weights follow so the true resistance stays the same */
  const changeVariant = (i: number, vid: string | undefined) => {
    const lib = useStore.getState().library, ex = sess.exercises[i], d = lib[ex.exercise];
    if (vid === ex.variant) return;
    const xOld = extraLoad(ex), xNew = extraLoad({ ...st.extrasOf(ex.exercise, vid), unit: ex.unit });
    const from = resFit(withVariant(d, ex.variant), xOld), to = resFit(withVariant(d, vid), xNew), inc = d?.increment ?? 2.5;
    const match = converter(from, to, xOld, xNew, inc);
    const matched = (from || to) && ex.sets.some((s) => s.weight != null && !s.done);
    // a variation trained before starts from its own last weights; a new one from the same true resistance
    const prev = vid ? lastLog(ex.exercise, sessions, sess, vid) : null;
    const pw = prev ? working(prev.sets) : [];
    const prevW = (k: number) => pw[k]?.weight ?? pw[pw.length - 1]?.weight ?? null;
    updateEx(id, i, (x) => ({ ...x, variant: vid, setup: undefined, bwf: undefined, base: undefined, bw: undefined, ...st.extrasOf(ex.exercise, vid),
      sets: prev ? x.sets.map((s, k) => (s.done || s.warm ? s : { ...s, weight: prevW(working(x.sets.slice(0, k)).length) ?? s.weight })) : matched ? x.sets.map((s) => (s.done ? s : { ...s, weight: match(s.weight) })) : x.sets }));
    if (prev) st.say(`Weights from your last ${variantOf(d, vid)?.machine ?? "session"}`);
    else if (matched) st.say("Weights matched to the same true resistance");
  };
  /** one side at a time: remembered for the exercise, so the next session starts that way */
  const setUni = (i: number, on: boolean) => {
    const name = sess.exercises[i].exercise;
    updateEx(id, i, (x) => ({ ...x, uni: on || undefined, sets: x.sets.map((s) => (on ? s : { ...s, sides: undefined, first: undefined })) }));
    st.setExercise(name, { uni: on || undefined });
  };
  const patchSide = (i: number, j: number, side: "l" | "r", n: number | null) => updateEx(id, i, (e) => ({ ...e, sets: e.sets.map((s, k) => {
    if (k !== j) return s;
    const sides = { l: s.sides?.l ?? null, r: s.sides?.r ?? null, [side]: n };
    return { ...s, sides, ...settleSides(sides, s.sidesMyo ?? { l: [], r: [] }) };
  }) }));
  /** myo on or off for a set; a one-sided set goes back to counting its weaker side when it is switched off */
  const toggleMyo = (i: number, j: number) => updateEx(id, i, (e) => ({ ...e, sets: e.sets.map((s, k) => {
    if (k !== j) return s;
    if (!isMyo(s)) return { ...s, myoOn: true };
    return { ...s, myoOn: false, myo: [], sidesMyo: undefined, ...(e.uni && s.sides ? settleSides(s.sides, { l: [], r: [] }) : {}) };
  }) }));
  /** the mini-sets of one side of a one-sided myo set; a mini-set is added to or removed from both sides together */
  const patchMini = (i: number, j: number, p: { side?: "l" | "r"; at?: number; n?: number | null; add?: boolean; drop?: boolean }) => updateEx(id, i, (e) => ({ ...e, sets: e.sets.map((s, k) => {
    if (k !== j) return s;
    let m = { l: (s.sidesMyo?.l ?? []).slice(), r: (s.sidesMyo?.r ?? []).slice() };
    if (p.add) m = { l: [...m.l, 0], r: [...m.r, 0] };
    else if (p.drop) m = { l: m.l.slice(0, -1), r: m.r.slice(0, -1) };
    else if (p.side && p.at != null) m[p.side][p.at] = p.n ?? 0;
    const sides = { l: s.sides?.l ?? null, r: s.sides?.r ?? null };
    return { ...s, sidesMyo: m, ...settleSides(sides, m) };
  }) }));
  const patchSet = (i: number, j: number, p: Partial<SetLog>) => updateEx(id, i, (e) => ({ ...e, sets: e.sets.map((s, k) => (k === j ? { ...s, ...p } : s)) }));
  /** mark a set as a warm-up or back as a working set; warm-ups move to the front, so working sets stay numbered 1, 2, 3 */
  const setWarm = (i: number, j: number, on: boolean) => updateEx(id, i, (e) => ({ ...e, sets: warmFirst(e.sets.map((s, k) => (k !== j ? s : on ? { ...s, warm: true, myoOn: false, myo: [] } : { ...s, warm: undefined }))) }));

  return (
    <div>
      <header className="top">
        <button className="btn ghost icon" onClick={closeSession} aria-label="Back to sessions"><ArrowLeft /></button>
        <div><h2 style={{ lineHeight: 1 }}>{sess.name}</h2><div className="dim small">Week {sess.week}, {done} of {total} sets{sess.started ? <span className="num">, {clock((sess.status === "done" ? sess.finished ?? now : now) - sess.started)}</span> : null}</div></div>
        {readOnly ? <button className="btn" onClick={() => st.reopenSession(id)}>Edit</button> : <div className="row" style={{ gap: 6 }}>
          {sess.status === "active" && <button className="btn ghost danger icon" aria-label="Discard session" title="Discard session" onClick={() => confirm("Discard this session?") && st.deleteSession(id)}><Trash2 size={18} /></button>}
          <button className="btn primary" onClick={() => (settings.mode === "sheet" ? st.finishSession(id, {}) : setFinishing(true))}>Finish</button></div>}
      </header>

      {!readOnly && <HeartRateChip />}
      {readOnly && sess.hr && <p className="faint xs num" style={{ marginBottom: 8 }}>Heart rate: average {sess.hr.avg} bpm, peak {sess.hr.max} bpm</p>}
      {plan?.note && <p className="target" style={{ marginBottom: 12 }}><span><b>Coach:</b> {plan.note}</span></p>}
      {plan?.video && (
        <button className="btn" style={{ marginBottom: 16 }} onClick={() => void openLink(plan.video!)}><PlayCircle size={18} /> Follow along on {hostOf(plan.video)}</button>
      )}
      {!readOnly && <FormBeforeSession sessionId={id} fresh={done === 0} exercises={sess.exercises.map((e) => e.exercise)} demos={Object.fromEntries((plan?.items ?? []).map((p) => [p.exercise, p.link]))} />}
      <SessionComments sessionId={id} />
      <button className="note-line session-note" onClick={() => setSessionNote(true)} aria-label="Session note">
        {sess.note ? <span><b>Session:</b> {sess.note}</span> : <span className="faint">{readOnly ? "No session note" : "Add a note for this session"}</span>}
      </button>
      <div className="row" style={{ marginBottom: 8, gap: 4 }}>
        {sess.exercises.length > 1 && <button className="btn sm ghost" onClick={() => foldAll(!allShut)}>{allShut ? <ChevronsUpDown size={16} /> : <ChevronsDownUp size={16} />} {allShut ? "Open all" : "Fold all"}</button>}
        {!readOnly && sess.exercises.length > 1 && <button className="btn sm ghost" onClick={() => setOrdering(true)}><ArrowUpDown size={16} /> Change order</button>}
        {!readOnly && <button className="btn sm ghost" onClick={() => setSessionRest(true)}><Timer size={16} /> Rest {clockSec(sess.rest ?? settings.restSec)}{sess.rest != null ? "" : ", default"}</button>}
      </div>
      {!readOnly && <ToolLegend />}
      {ordering && <OrderSheet id={id} exercises={sess.exercises} onClose={() => setOrdering(false)} />}
      {sessionRest && (
        <Sheet title="Rest for this session" onClose={() => setSessionRest(false)}>
          <label className="field"><span>Rest after each set (min:sec)</span><TimeBox label="Rest after each set" min={5} value={sess.rest ?? settings.restSec} onCommit={(s) => st.setSessionRest(id, s)} /></label>
          <p className="faint xs">Applies to every exercise today, unless one has its own rest below. Your default is {clockSec(settings.restSec)}, set in More.</p>
          {sess.rest != null && <button className="btn sm ghost" style={{ justifySelf: "start" }} onClick={() => st.setSessionRest(id, undefined)}>Use the default again</button>}
          <button className="btn primary" onClick={() => setSessionRest(false)}>Done</button>
        </Sheet>
      )}
      {sessionNote && (
        <Sheet title="Session note" onClose={() => setSessionNote(false)}>
          <textarea className="input" style={{ minHeight: 110, padding: 8 }} defaultValue={sess.note ?? ""} placeholder="Sleep, energy, injuries, gym crowd, anything that explains the day" onBlur={(e) => st.setSessionNote(id, e.target.value.trim())} />
          <button className="btn primary" onClick={() => setSessionNote(false)}>Done</button>
        </Sheet>
      )}

      {needSoreness.length > 0 && (
        <div style={{ marginBottom: 16 }}><Fold title="How sore were these muscles after last time?" hint={`${needSoreness.length} to rate. It tells the app whether to add or hold sets next week.`} open>
          {needSoreness.map((f) => (
            <div key={f.id} className="fb-row">
              <b>{f.muscle}</b>
              <Seg full tone={(v) => (v === 0 ? "blu" : v === 3 ? "red" : "grn")} value={-1} label={`${f.muscle} soreness`} options={sorenessLabels.map((l, v) => ({ v, label: l.replace("Healed just in time", "Just healed").replace("Never sore", "None").replace("Healed early", "Early") }))} onChange={(v) => st.setSoreness(f.id, v)} />
            </div>
          ))}
        </Fold></div>
      )}

      {sess.exercises.map((ex, i) => {
        const item = plan?.items.find((p) => p.letter === ex.letter && p.exercise === ex.exercise) ?? plan?.items.find((p) => p.exercise === ex.exercise) ?? plan?.items[i];
        // compare with the last time the same variation was trained, else with the last of any
        const lastSame = ex.variant ? lastLog(ex.exercise, sessions, sess, ex.variant) : null;
        const last = lastSame ?? lastLog(ex.exercise, sessions, sess);
        const def = library[ex.exercise];
        const vr = variantOf(def, ex.variant);
        const setupNow = ex.setup ?? vr?.setup ?? def?.setup ?? [];
        const xl = extraLoad(ex), fit = resFit(withVariant(def, ex.variant), xl);
        const tgt = item ? suggestTarget(item, last, def, (ex.variant && exHistory(ex.exercise, sessions, sess, ex.variant).length ? exHistory(ex.exercise, sessions, sess, ex.variant) : exHistory(ex.exercise, sessions, sess))) : null;
        const inc = def?.increment ?? defaultIncrement(ex.unit ?? "kg");
        const unit = ex.unit ?? "kg";
        const prevSets = last ? working(last.sets) : [];
        const first = working(ex.sets).find((s) => s.weight != null)?.weight ?? null;
        const g = grp[i];
        const col = muscleColor(muscleOf(ex.exercise));
        const reviews = forms.filter((f) => f.exercise.trim().toLowerCase() === ex.exercise.trim().toLowerCase());
        const mob = isMobility(def, item), mmode = mobMode(item, def?.timer);
        const timer = mob ? mobTimer(mmode, item, ex.timer, def?.timer) : ex.timer ?? item?.timer ?? def?.timer;
        const demo = item?.link;
        const own = def?.link;
        const shut = isShut(ex);
        const wsets = working(ex.sets), doneN = wsets.filter((s) => s.done).length;
        return (
          <article className={`ex ${g.size > 1 ? `ss ${g.first ? "ss-first" : ""} ${g.last ? "ss-last" : ""}` : ""}`} key={ex.letter + ex.exercise + i} style={{ "--mc": col } as CSSProperties}>
            {g.size > 1 && g.first && <div className="ss-tag">{g.slots === g.size ? `Superset of ${g.size}: alternate, rest after the last` : g.slots === 1 ? `${g.size} exercises back to back: rest after each round` : `Superset of ${g.slots} sets, ${g.size} exercises: alternate, rest after each round`}</div>}
            {g.size > 1 && g.first && (() => {
              const f = flowOf(i);
              if (!f.next) return <div className="ss-flow"><span>All rounds done</span></div>;
              const nx = sess.exercises[f.next.ex];
              return (
                <div className="ss-flow" aria-live="polite">
                  <span><b>{`Round ${f.next.round + 1} of ${f.rounds}.`}</b> Next: <b>{`${nx.letter} ${nx.exercise}`}</b>{`, set ${f.next.set + 1}`}</span>
                  <div className="ss-steps">
                    {f.steps.filter((o) => o.round === f.next!.round).map((o) => <span key={o.m} className={`ss-step ${sess.exercises[o.ex].sets[o.set]?.done ? "done" : ""} ${o === f.next ? "next" : ""}`}><b>{sess.exercises[o.ex].letter}</b> {sess.exercises[o.ex].exercise}</span>)}
                  </div>
                </div>
              );
            })()}
            <div className="ex-head">
              <button type="button" className="ex-toggle" aria-expanded={!shut} aria-label={`${shut ? "Open" : "Fold"} ${ex.exercise}`} onClick={() => setFold({ ...fold, [exKey(ex)]: !shut })}>
                <span className="letter" style={{ background: `color-mix(in srgb, ${col} 55%, var(--s1))`, color: "#0b0d10", borderColor: col }}>{ex.letter}</span>
                <span className="ex-name">{ex.exercise}{vr && <span className="vtag">{vr.machine}</span>}</span>
                {shut && <span className="ex-sum num dim xs">{ex.skipped ? "Skipped" : <>{setsSummary(ex.sets) || `${wsets.length} sets`}{doneN < wsets.length && doneN > 0 ? `, ${doneN}/${wsets.length} done` : ""}</>}</span>}
                {shut ? <ChevronDown size={18} aria-hidden="true" /> : <ChevronUp size={18} aria-hidden="true" />}
              </button>
              {!shut && <div className="ex-sub dim xs"><span>{(vr || !readOnly) && <button type="button" className={`vchip ${vr ? "on" : ""}`} aria-label={`Variation of ${ex.exercise}: ${vr?.machine ?? "none"}`} onClick={() => setMenu({ i, kind: "machine" })}>{vr ? vr.machine : def?.variants?.length ? "Choose variation" : "Variation"}</button>}<span className="mus">{muscleOf(ex.exercise)}</span>{ex.filler ? ", filler" : ""}{ex.rir != null ? `, plan ${rpeMode ? "RPE" : "RIR"} ${rpeMode ? 10 - ex.rir : ex.rir}` : ""}{ex.bwf ? `, +${Math.round(ex.bwf * 100)}% bodyweight${ex.bw ? ` (${fmtW(ex.bw)} kg)` : ""}` : ""}{ex.base ? `, +${fmtW(ex.base)} kg base` : ""}{vr && [vr.brand, vr.gym, vr.label].some(Boolean) ? `, ${[vr.brand, vr.gym, vr.label].filter(Boolean).join(", ")}` : ""}{restFor(sess, ex, library, settings.restSec) !== settings.restSec ? `, rest ${clockSec(restFor(sess, ex, library, settings.restSec))}` : ""}</span>
              <div className="row tools">
                <button className="btn ghost icon sm" aria-label={`Form videos for ${ex.exercise}`} onClick={() => setMenu({ i, kind: "form" })}><PlayCircle size={17} color={demo || own || reviews.length > 0 ? "var(--accent)" : undefined} /></button>
                <button className="btn ghost icon sm" aria-label="Warm-up sets" onClick={() => setMenu({ i, kind: "warm" })}><Flame size={17} /></button>
                <button className="btn ghost icon sm" aria-label="Plate calculator" onClick={() => setMenu({ i, kind: "plates" })}><Disc3 size={17} /></button>
                <button className="btn ghost icon sm" aria-label="Swap exercise" onClick={() => setMenu({ i, kind: "swap" })}><Repeat size={17} /></button>
                <button className="btn ghost icon sm" aria-label="Note" onClick={() => setMenu({ i, kind: "note" })}><StickyNote size={17} color={ex.note || def?.note ? "var(--accent)" : undefined} /></button>
                <button className="btn ghost icon sm" aria-label="More for this exercise" onClick={() => setMenu({ i, kind: "more" })}><MoreHorizontal size={17} color={ex.uni || ex.rest != null || def?.rest != null || vr || setupNow.length || g.size > 1 ? "var(--accent)" : undefined} /></button>
              </div>
              </div>}
            </div>
            {ex.skipped && !readOnly && <div className="row" style={{ gap: 8, margin: "0 0 8px 38px" }}><button className="btn sm" onClick={() => updateEx(id, i, (x) => ({ ...x, skipped: undefined }))}>Undo skip</button><span className="faint xs">Left out of this session when you finish.</span></div>}
            {!shut && <>
            {(vr?.note || setupNow.length > 0) && (
              <button className="note-line" onClick={() => setMenu({ i, kind: "machine" })} aria-label={`Machine settings for ${ex.exercise}`}>
                {setupNow.length > 0 && <span><b>Setup:</b> {setupNow.map((x) => `${x.k} ${x.v}`.trim()).join(", ")}</span>}
                {vr?.note && <span><b>{vr.machine}:</b> {vr.note}</span>}
              </button>
            )}
            {(def?.note || ex.note) && (
              <button className="note-line" onClick={() => setMenu({ i, kind: "note" })} aria-label={`Edit notes for ${ex.exercise}`}>
                {def?.note && <span><b>Always:</b> {def.note}</span>}
                {ex.note && <span><b>Today:</b> {ex.note}</span>}
              </button>
            )}
            {def?.lever && (() => { const w = first ?? tgt?.weight ?? null; if (!w) return null; const e = summarize(def.lever, w); return e.bottom == null || e.top == null ? null : <div className="target"><span>Effective load at {fmtW(w)} {unit} on the arm: <b className="num">{fmtW(Math.round(e.bottom * 10) / 10)} kg</b> at the bottom, <b className="num">{fmtW(Math.round(e.top * 10) / 10)} kg</b> at the top</span></div>; })()}
            {item?.note && <div className="target"><span><b>Coach:</b> {item.note}</span></div>}
            {item?.desc && <div className="target"><span>Prescribed <b>{item.desc}</b></span></div>}
            {mob && mobLine(mmode, item, timer) && <div className="target"><span>Prescribed <b>{mobLine(mmode, item, timer)}</b></span></div>}
            {!mob && item?.pause && <div className="target"><span>Pause <b className="num">{item.pause} s</b> at the bottom</span></div>}
            {tgt && !item?.scheme && !(item?.pct != null && item.lift && settings.tms?.[item.lift]) && (
              <div className="target">
                {tgt.perSet ? <span>Aim <b className="num">{tgt.perSet.map((q) => `${fmtW(q.weight)}x${q.reps}`).join(", ")}</b></span> : tgt.weight != null ? <span>Aim <b className="num">{fmtW(tgt.weight)} {unit}</b>{fit ? <> (true <b className="num">{fmtW(r1(trueRes(fit, tgt.weight, xl)))}</b>)</> : null} for <b>{item?.repLo}{item && item.repHi !== item.repLo ? `-${item.repHi}` : ""}</b> reps</span> : <span>Aim for <b>{item?.repLo}{item && item.repHi !== item.repLo ? `-${item.repHi}` : ""}</b> reps{tgt.amrapLast ? ", last set to failure" : ""}</span>}
                <span className="faint">{tgt.note}</span>
              </div>
            )}
            {ex.variant && last && !lastSame && <p className="faint xs vnote">No {vr?.machine ?? "variation"} logged yet. Last is from {variantOf(def, last.variant)?.machine ?? "an earlier session"}.</p>}
            {timer && !readOnly && <TimerButton timer={timer} onStart={() => setRunning(i)} onEdit={() => setMenu({ i, kind: "timer" })} />}
            {ex.timerResult && <p className="faint xs">Last timer run: {ex.timerResult.rounds} {ex.timerResult.rounds === 1 ? "round" : "rounds"}, {clockSec(ex.timerResult.sec)}</p>}
            <div className="sets">
              {mob ? <div className="set head mob"><span /><span>Last</span><span style={{ textAlign: "center" }}>{mmode === "hold" ? "Seconds" : mmode === "steps" ? "Rounds" : "Reps"}</span><span /></div> : <div className={`set head ${fit ? "tr" : ""} ${ex.uni ? "uni" : ""}`}><span /><span /><span>Last</span><span style={{ textAlign: "center" }}>{unit}</span>{fit && <span style={{ textAlign: "center" }} title="True resistance">True</span>}<span style={{ textAlign: "center" }}>Reps</span><button type="button" style={{ textAlign: "center", background: "none", border: 0, padding: 0, font: "inherit", color: "inherit", textDecoration: "underline dotted", textUnderlineOffset: 3, cursor: "pointer" }} title="What is RIR?" aria-label={rpeMode ? "RPE: what it means" : "RIR: what it means"} onClick={() => openLearn("terms", rpeMode ? "rpe" : "rir")}>{rpeMode ? "RPE" : "RIR"}</button><span /></div>}
              {ex.sets.map((s, j) => {
                const nw = working(ex.sets.slice(0, j + 1)).length, label = s.warm ? `Warm-up ${j + 1}` : `Set ${nw}`;
                const p = s.warm ? undefined : prevSets[nw - 1] ?? prevSets[prevSets.length - 1];
                const rirClass = s.rir == null ? "" : s.rir <= 0 ? "rir-1" : s.rir === 1 ? "rir-2" : s.rir === 2 ? "rir-3" : "rir-4";
                return (
                  <div key={j} className="set-block">
                  <div className={`set ${mob ? "mob" : fit ? "tr" : ""} ${ex.uni ? "uni" : ""} ${s.done ? "done" : ""} ${s.warm ? "warm" : ""} ${!readOnly && g.size === 1 && !ex.skipped && j === ex.sets.findIndex((q) => !q.done) ? "up" : ""} ${g.size > 1 && flowOf(i - g.pos).next?.ex === i && flowOf(i - g.pos).next?.set === j ? "next" : ""}`}>
                    {mob ? <span className="n num" aria-hidden="true">{nw}</span> : <>
                    {s.warm ? <span className="n num" aria-hidden="true">W</span>
                    : <button className={`n num myo-toggle ${isMyo(s) ? "on" : ""}`} aria-pressed={isMyo(s)} aria-label={`${label} myo-reps`} title="Tap to make this a myo-rep set" disabled={readOnly}
                      onClick={() => toggleMyo(i, j)}>{isMyo(s) ? "M" : nw}</button>}
                    <button className={`warm-toggle ${s.warm ? "on" : ""}`} aria-pressed={!!s.warm} aria-label={`${label} is a warm-up`} title="Warm-up: kept in the log, not counted as training" disabled={readOnly} onClick={() => setWarm(i, j, !s.warm)}>W</button>
                    </>}
                    <span className="prev num">{p && p.reps != null ? `${fmtW(p.weight) || "-"}x${p.sides ? `${p.sides.l ?? "-"}/${p.sides.r ?? "-"}` : repsText(p)}` : "-"}</span>
                    {!mob && <>
                    <WeightCell value={s.weight} text={!!ex.bwf || !!ex.base || s.weight != null && s.weight < 0} label={`${label} weight`} placeholder={fmtW(p?.weight ?? null) || "0"} onChange={(v) => patchSet(i, j, { weight: v })} />
                    {fit && <WeightCell value={s.weight == null ? null : r1(trueRes(fit, s.weight, xl))} text={false} label={`${label} true resistance`} placeholder="-" onChange={(v) => patchSet(i, j, { weight: v == null ? null : Math.round(weightFor(fit, v, xl) * 10) / 10 })} />}
</>}
                    {ex.uni ? <input className="cell num uni-reps" readOnly aria-label={`${label} reps, left and right`} placeholder="L / R" value={s.sides ? `${s.sides.l ?? "-"} / ${s.sides.r ?? "-"}` : ""} />
                    : <RepsCell s={s} placeholder={s.warm ? "0" : s.tr ? `${s.tr}${s.amrap ? "+" : ""}` : item?.repLo ? String(item.repLo) : "0"} onChange={(v) => patchSet(i, j, v)} />}
                    {!mob && <EffCell rir={s.rir} rpe={rpeMode} tone={rirClass} label={`${label} ${rpeMode ? "RPE" : "reps in reserve"}`} placeholder={ex.rir != null && !s.warm ? String(rpeMode ? 10 - ex.rir : ex.rir) : "-"} onChange={(v) => patchSet(i, j, { rir: v })} />}
                    <button className={`disc ${rirClass}`} aria-pressed={!!s.done} aria-label={`${label} done`} onClick={() => toggleSet(id, i, j)}>
                      {s.done ? <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg> : null}
                    </button>
                  </div>
                  {ex.uni && (
                    <div className="myo-strip uni-strip" aria-label={`${label} left and right`}>
                      <div className="uni-c"><span className="faint xs">L</span><IntBox empty min={0} max={200} label={`${label} left reps`} value={s.sides?.l ?? null} className="input num myo-in" onCommit={(n) => patchSide(i, j, "l", n)} /></div>
                      <div className="uni-c"><span className="faint xs">R</span><IntBox empty min={0} max={200} label={`${label} right reps`} value={s.sides?.r ?? null} className="input num myo-in" onCommit={(n) => patchSide(i, j, "r", n)} /></div>
                      <div className="uni-c"><span className="faint xs">First</span><Seg value={s.first ?? "L"} label={`${label} first side`} options={[{ v: "L" as const, label: "L" }, { v: "R" as const, label: "R" }]} onChange={(v) => patchSet(i, j, { first: v })} /></div>
                    </div>
                  )}
                  {isMyo(s) && ex.uni && (
                    <div className="myo-strip uni-mini" aria-label={`${label} mini-sets, left and right`}>
                      <span className="faint xs uni-mini-h">Mini-sets, each side</span>
                      {(["l", "r"] as const).map((side) => (
                        <div key={side} className="uni-mini-row"><span className="faint xs">{side.toUpperCase()}</span>
                          {(s.sidesMyo?.[side] ?? []).map((m, k) => <IntBox key={k} empty min={0} max={60} label={`${label} ${side === "l" ? "left" : "right"} mini-set ${k + 1} reps`} value={m || null} className="input num myo-in" onCommit={(n) => patchMini(i, j, { side, at: k, n })} />)}
                        </div>
                      ))}
                      {!readOnly && <div className="row" style={{ gap: 6 }}>
                        <button className="btn sm" onClick={() => { patchMini(i, j, { add: true }); st.startRest(settings.myoRest ?? 15); }}>+ Mini-set, rest {settings.myoRest ?? 15} s</button>
                        {(s.sidesMyo?.l.length ?? 0) > 0 && <button className="btn ghost icon sm" aria-label="Remove the last mini-set" onClick={() => patchMini(i, j, { drop: true })}><Minus size={16} /></button>}
                      </div>}
                    </div>
                  )}
                  {isMyo(s) && !ex.uni && (
                    <div className="myo-strip" aria-label={`${label} mini-sets`}>
                      <span className="faint xs">Mini-sets</span>
                      {s.myo.map((m, k) => <IntBox key={k} empty min={0} max={60} label={`${label} mini-set ${k + 1} reps`} value={m || null} className="input num myo-in"
                        onCommit={(n) => patchSet(i, j, { myo: s.myo.map((x, q) => (q === k ? n ?? 0 : x)) })} />)}
                      {!readOnly && <button className="btn sm" onClick={() => { patchSet(i, j, { myo: [...s.myo, 0] }); st.startRest(settings.myoRest ?? 15); }}>+ Mini-set, rest {settings.myoRest ?? 15} s</button>}
                      {!readOnly && s.myo.length > 0 && <button className="btn ghost icon sm" aria-label="Remove the last mini-set" onClick={() => patchSet(i, j, { myo: s.myo.slice(0, -1) })}><Minus size={16} /></button>}
                    </div>
                  )}
                  </div>
                );
              })}
            </div>
            {prs.filter((p) => p.ex === i).map((p) => <div key={p.kind} className="pr"><span className="pill rec">{PR_LABEL[p.kind]}</span><span className="small">Set {p.set + 1}: {p.text}</span></div>)}
            <div className="addset">
              <button className="btn sm ghost" onClick={() => updateEx(id, i, (e) => ({ ...e, sets: [...e.sets, { weight: working(e.sets).slice(-1)[0]?.weight ?? null, reps: null, myo: [] }] }))}><Plus size={16} /> Add set</button>
              {!readOnly && <button className="btn sm ghost" onClick={() => updateEx(id, i, (e) => ({ ...e, sets: warmFirst([...e.sets, { weight: null, reps: null, myo: [], warm: true }]) }))}><Plus size={16} /> Warm-up</button>}
              {ex.sets.length > 1 && <button className="btn sm ghost" onClick={() => updateEx(id, i, (e) => ({ ...e, sets: e.sets.slice(0, -1) }))}><Minus size={16} /> Remove set</button>}
              {!readOnly && <button className="btn sm ghost" aria-label="Myo-reps on the last set" onClick={() => toggleMyo(i, ex.sets.length - 1)}><Zap size={16} /> Myo</button>}
              {!readOnly && working(ex.sets).length > 1 && <button className="btn sm ghost" disabled={first == null || working(ex.sets).every((s) => s.done || s.weight === first)} title={first == null ? "Enter the weight of set 1 first" : `Set every set that is not done to ${fmtW(first)}`} onClick={() => updateEx(id, i, (e) => ({ ...e, sets: e.sets.map((s) => (s.warm || s.done ? s : { ...s, weight: first })) }))}><Equal size={16} /> Same weight</button>}
              {last && <button className="btn sm ghost" onClick={() => updateEx(id, i, (e) => ({ ...e, sets: e.sets.map((s, k) => { if (s.warm) return s; const q = working(e.sets.slice(0, k)).length; return { ...s, weight: prevSets[q]?.weight ?? prevSets[prevSets.length - 1]?.weight ?? s.weight, reps: prevSets[q]?.reps ?? s.reps, myo: prevSets[q]?.myo ?? s.myo, ...(e.uni ? { sides: prevSets[q]?.sides ?? s.sides, first: prevSets[q]?.first ?? s.first } : {}) }; }) }))}>Copy last</button>}
            </div>
            </>}

            {menu?.i === i && menu.kind === "more" && (() => {
              const go = (fn: () => void) => () => { setMenu(null); fn(); };
              const rows: { icon: typeof Flame; label: string; hint?: string; on?: boolean; show: boolean; off?: boolean; run: () => void }[] = [
                { icon: SkipForward, label: "Skip today", hint: "Leaves it out of this session. You can undo it.", show: !readOnly, run: () => updateEx(id, i, (x) => ({ ...x, skipped: true })) },
                { icon: ArrowLeftRight, label: ex.uni ? "Back to both sides together" : "One side at a time", hint: "Reps for the left and the right side, and which side went first.", on: !!ex.uni, show: !readOnly, run: () => setUni(i, !ex.uni) },
                { icon: ArrowUp, label: "Move up", show: !readOnly && sess.exercises.length > 1, off: i === 0, run: () => st.moveGroup(id, i, -1) },
                { icon: ArrowDown, label: "Move down", show: !readOnly && sess.exercises.length > 1, off: i + g.size >= sess.exercises.length, run: () => st.moveGroup(id, i, 1) },
                { icon: Layers, label: g.sub > 0 ? "Separate from the set above" : "Same set as the exercise above", hint: "Done back to back, A1.1 then A1.2.", on: g.sub > 0, show: i > 0 && !readOnly, run: () => st.joinExercise(id, i, g.sub === 0) },
                { icon: g.pos > 0 ? Unlink2 : Link2, label: g.pos > 0 ? "Remove from superset" : "Superset with the exercise above", on: g.pos > 0, show: i > 0 && !readOnly, run: () => st.linkExercise(id, i, g.pos === 0) },
              ];
              const more: { icon: typeof Flame; label: string; on?: boolean; show: boolean; kind: NonNullable<typeof menu>["kind"] }[] = [
                { icon: Timer, label: "Rest time", on: ex.rest != null || def?.rest != null, show: true, kind: "rest" },
                { icon: Timer, label: "Timed steps (PNF)", on: !!timer, show: true, kind: "timer" },
                { icon: Cog, label: "Variation and settings", on: !!vr || setupNow.length > 0, show: !!(def?.variants?.length || def?.setup?.length || vr || !readOnly), kind: "machine" },
                { icon: Ruler, label: "Machine mechanical advantage", on: !!def?.lever, show: showAdv, kind: "lever" },
                { icon: Video, label: "Technique and bar path", on: !!(ex.tech || ex.paths?.length), show: showAdv, kind: "tech" },
              ];
              return (
                <Sheet title={ex.exercise} onClose={() => setMenu(null)}>
                  <div className="panel list">
                    {rows.filter((r) => r.show).map((r) => <button key={r.label} className="tool-row" disabled={r.off} onClick={go(r.run)}><r.icon size={18} color={r.on ? "var(--accent)" : undefined} aria-hidden="true" /><span><b>{r.label}</b>{r.hint && <span className="faint xs">{r.hint}</span>}</span></button>)}
                    {more.filter((r) => r.show).map((r) => <button key={r.label} className="tool-row" onClick={() => setMenu({ i, kind: r.kind })}><r.icon size={18} color={r.on ? "var(--accent)" : undefined} aria-hidden="true" /><span><b>{r.label}</b></span></button>)}
                    {!readOnly && <button className="tool-row danger" onClick={() => { if (confirm(`Remove ${ex.exercise} from this session? Your program is not changed.`)) { setMenu(null); st.removeFromSession(id, i); st.say(`${ex.exercise} removed from this session`); } }}><Trash2 size={18} aria-hidden="true" /><span><b>Remove from this session</b><span className="faint xs">Your program is not changed.</span></span></button>}
                  </div>
                </Sheet>
              );
            })()}
            {menu?.i === i && menu.kind === "warm" && (
              <Sheet title={`Warm-up for ${ex.exercise}`} onClose={() => setMenu(null)}>
                {first ? (
                  <div className="stack"><p className="dim small">Ramps to your first working set of {fmtW(first)} {unit}. Rest 45 to 60 seconds between.</p>
                    <table className="t"><thead><tr><th>Set</th><th>Load</th><th>Reps</th></tr></thead><tbody>
                      {warmups(first, inc).map((w, k) => <tr key={k}><td>{k + 1}</td><td className="num"><b>{fmtW(w.weight)} {unit}</b></td><td>{w.reps}</td></tr>)}
                      <tr><td>Work</td><td className="num"><b>{fmtW(first)} {unit}</b></td><td>{item?.repLo}{item && item.repHi !== item.repLo ? `-${item.repHi}` : ""}</td></tr></tbody></table>
                    {!readOnly && warmups(first, inc).length > 0 && <button className="btn" style={{ justifySelf: "start" }} onClick={() => { updateEx(id, i, (e) => ({ ...e, sets: warmFirst([...e.sets, ...warmups(first, inc).map((w) => ({ weight: w.weight, reps: null, myo: [] as number[], warm: true }))]) })); setMenu(null); }}>Add these as warm-up sets</button>}</div>
                ) : <p className="dim">Enter a working weight first and the ramp is built from it.</p>}
              </Sheet>
            )}
            {menu?.i === i && menu.kind === "plates" && (
              <Sheet title="Plate calculator" onClose={() => setMenu(null)}><PlateCalc start={first} unit={unit} /></Sheet>
            )}
            {menu?.i === i && menu.kind === "note" && (
              <Sheet title={`Notes: ${ex.exercise}`} onClose={() => setMenu(null)}>
                <label className="field"><span>Always show for this exercise</span>
                  <textarea className="input" style={{ minHeight: 84, padding: 8 }} defaultValue={def?.note ?? ""} placeholder="Seat setting, grip, pin position, cues" onBlur={(e) => st.setExercise(ex.exercise, { note: e.target.value.trim() || undefined })} /></label>
                <label className="field"><span>Only this session</span>
                  <textarea className="input" style={{ minHeight: 84, padding: 8 }} defaultValue={ex.note ?? ""} placeholder="How it felt today, what to change" onBlur={(e) => updateEx(id, i, (x) => ({ ...x, note: e.target.value.trim() || null }))} /></label>
                <p className="faint xs">Both show on the logger as soon as they are written. The first one returns every time you log this exercise.</p>
                <button className="btn primary" onClick={() => setMenu(null)}>Done</button>
              </Sheet>
            )}
            {menu?.i === i && menu.kind === "form" && <FormVideos exercise={ex.exercise} demo={demo} own={own} reviews={reviews} onClose={() => setMenu(null)} />}
            {menu?.i === i && menu.kind === "rest" && (
              <Sheet title={`Rest: ${ex.exercise}`} onClose={() => setMenu(null)}>
                <label className="field"><span>Only this session (min:sec)</span>
                  <TimeBox label="Rest after each set, this session" min={5} value={ex.rest ?? sess.rest ?? def?.rest ?? settings.restSec} onCommit={(s) => updateEx(id, i, (x) => ({ ...x, rest: s }))} /></label>
                {ex.rest != null && <button className="btn sm ghost" style={{ justifySelf: "start" }} onClick={() => updateEx(id, i, (x) => ({ ...x, rest: undefined }))}>Clear this session's rest</button>}
                <label className="field"><span>Always for this exercise (min:sec)</span>
                  <TimeBox label="Rest after each set, always" min={5} value={def?.rest ?? settings.restSec} onCommit={(s) => st.setExercise(ex.exercise, { rest: s })} /></label>
                {def?.rest != null && <button className="btn sm ghost" style={{ justifySelf: "start" }} onClick={() => st.setExercise(ex.exercise, { rest: undefined })}>Stop using an always-rest</button>}
                <p className="faint xs">The timer starts after the last set of an exercise or superset. This session's rest wins over the session setting, then over "always". The default is {clockSec(settings.restSec)}. In a superset the longest rest counts.</p>
                <button className="btn primary" onClick={() => setMenu(null)}>Done</button>
              </Sheet>
            )}
            {menu?.i === i && menu.kind === "machine" && (
              <MachineSheet exercise={ex.exercise} current={ex.variant} setup={setupNow} onClose={() => setMenu(null)} onPick={(v) => changeVariant(i, v)}
                onSetup={(items) => { updateEx(id, i, (x) => ({ ...x, setup: items })); const lib = useStore.getState().library[ex.exercise]; if (ex.variant) st.setExercise(ex.exercise, { variants: lib?.variants?.map((v) => (v.id === ex.variant ? { ...v, setup: items.length ? items : undefined } : v)) }); else st.setExercise(ex.exercise, { setup: items.length ? items : undefined }); }} />
            )}
            {menu?.i === i && menu.kind === "timer" && (
              <TimerSheet name={ex.exercise} current={timer} hasDefault={!!def?.timer} onClose={() => setMenu(null)}
                onSave={(t, always) => { if (always) { st.setExercise(ex.exercise, { timer: t }); updateEx(id, i, (x) => ({ ...x, timer: undefined })); } else updateEx(id, i, (x) => ({ ...x, timer: t })); setMenu(null); }}
                onRemove={() => { st.setExercise(ex.exercise, { timer: undefined }); updateEx(id, i, (x) => ({ ...x, timer: undefined })); setMenu(null); }} />
            )}
            {running === i && timer && (
              <TimerRun name={ex.exercise} timer={timer} onEnd={(r) => {
                setRunning(null);
                updateEx(id, i, (x) => {
                  const sets = x.sets.slice(); const k = r.whole ? sets.findIndex((q) => !q.warm && !q.done) : -1;
                  const val = mob && mmode === "hold" ? r.sec : r.rounds;
                  if (k >= 0 && x.uni) {
                    // one side per run: the side that goes first, then the other; the set is done when both have a result
                    const cur = sets[k], order: ("l" | "r")[] = cur.first === "R" ? ["r", "l"] : ["l", "r"];
                    const side = order.find((q) => cur.sides?.[q] == null) ?? order[1];
                    const sides = { l: cur.sides?.l ?? null, r: cur.sides?.r ?? null, [side]: val };
                    sets[k] = { ...cur, sides, ...settleSides(sides, cur.sidesMyo ?? { l: [], r: [] }), done: sides.l != null && sides.r != null };
                  } else if (k >= 0) sets[k] = { ...sets[k], reps: val, done: true };
                  return { ...x, sets, timerResult: { sec: r.sec, rounds: r.rounds, at: Date.now() } };
                });
              }} />
            )}
            {menu?.i === i && menu.kind === "lever" && <LeverSheet exercise={ex.exercise} weight={first ?? tgt?.weight ?? null} onClose={() => setMenu(null)} />}
            {menu?.i === i && menu.kind === "tech" && <TechSheet id={id} i={i} onClose={() => setMenu(null)} />}
            {menu?.i === i && menu.kind === "swap" && (
              <Sheet title={`Swap ${ex.exercise}`} onClose={() => { setMenu(null); setQ(""); }}>
                <p className="dim small">{q ? "All exercises" : `Same muscle (${muscleOf(ex.exercise)})`}. Loads reset to the new lift's history.</p>
                <div className="sheet-sticky stack" style={{ gap: 8 }}>
                  <input className="input" data-nav placeholder="Find an exercise" aria-label="Find an exercise" value={q} onChange={(e) => setQ(e.target.value)} />
                  <button className="btn" style={{ justifySelf: "start" }} onClick={() => { setCreating({ kind: "swap", i, name: q.trim() }); setMenu(null); }}><Plus size={16} /> {q.trim() ? `Create "${q.trim()}"` : "Create a new exercise"}</button>
                </div>
                <div className="list">{Object.values(library).filter((d) => d.name !== ex.exercise && (q ? d.name.toLowerCase().includes(q.toLowerCase()) : d.muscle === muscleOf(ex.exercise))).sort((a, b) => a.name.localeCompare(b.name)).map((d) => {
                  const lg = lastLog(d.name, sessions, sess);
                  return <button key={d.name} className="sess-row" onClick={() => swapTo(i, d.name)}>
                    <div><div className="ex-name" style={{ fontSize: "1.2rem" }}>{d.name}</div><div className="dim small">{lg ? `Last ${fmtW(working(lg.sets)[0]?.weight)}x${working(lg.sets)[0]?.reps}` : "No history"}</div></div></button>;
                })}</div>
              </Sheet>
            )}
          </article>
        );
      })}

      <div className="row" style={{ margin: "20px 0" }}>
        <button className="btn" onClick={() => setAdding(true)}><Plus size={17} /> Add exercise</button>
      </div>

      {adding && (
        <Sheet title="Add exercise" onClose={() => { setAdding(false); setQ(""); }}>
          {sess.exercises.length > 0 && <label className="row" style={{ gap: 8, marginBottom: 8 }}><input type="checkbox" checked={linkNew} onChange={(e) => setLinkNew(e.target.checked)} /><span className="small">Superset with {sess.exercises[sess.exercises.length - 1].exercise}</span></label>}
          <div className="sheet-sticky stack" style={{ gap: 8 }}>
            <input className="input" data-nav placeholder="Find an exercise" aria-label="Find an exercise" value={q} onChange={(e) => setQ(e.target.value)} />
            <button className="btn" style={{ justifySelf: "start" }} onClick={() => { setCreating({ kind: "add", i: -1, name: q.trim() }); setAdding(false); }}><Plus size={16} /> {q.trim() ? `Create "${q.trim()}"` : "Create a new exercise"}</button>
          </div>
          <div className="list">{Object.values(library).filter((d) => !q || d.name.toLowerCase().includes(q.toLowerCase())).sort((a, b) => a.name.localeCompare(b.name)).map((d) => (
            <button key={d.name} className="sess-row" onClick={() => { st.addExercise(id, d.name, linkNew); setAdding(false); setLinkNew(false); setQ(""); }}>
              <div><div className="ex-name" style={{ fontSize: "1.2rem" }}>{d.name}</div><div className="dim small">{d.muscle}</div></div></button>
          ))}</div>
        </Sheet>
      )}
      {creating && <ExerciseEditor name={null} initialName={creating.name} muscles={allMuscles} onClose={() => { setCreating(null); setQ(""); }}
        onSaved={(n) => { if (creating.kind === "add") { st.addExercise(id, n, linkNew); setLinkNew(false); } else swapTo(creating.i, n); }} />}
      {finishing && <FinishSheet id={id} onClose={() => setFinishing(false)} />}
    </div>
  );
}

function PlateCalc({ start, unit }: { start: number | null; unit: string }) {
  const { settings } = useStore();
  const [target, setTarget] = useState(String(start ?? 60));
  const lb = unit === "lb";
  const plates = lb ? [45, 35, 25, 10, 5, 2.5] : settings.plates;
  const bar = lb ? 45 : settings.bar;
  const t = Number(target.replace(",", ".")) || 0;
  const { out, rest } = plateLoad(t, bar, plates);
  if (unit === "pin") return <p className="dim">Pin-stack loads have no plates. Record the pin position as the weight.</p>;
  return (
    <div className="stack">
      <label className="field"><span>Target load ({unit})</span><input className="input num" inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} /></label>
      <div className="plates" aria-label={`Per side: ${out.join(", ")}`}>
        <div className="bar-stub" />
        {out.map((p, i) => <div key={i} className="plate" style={{ height: 36 + p * (lb ? 1.1 : 2.2), width: 14 + (p > 10 ? 6 : 0), background: PLATE_COLORS[p] ?? "#999" }}>{p}</div>)}
      </div>
      <p className="dim small">Per side on a {bar} {unit} bar: <b className="num" style={{ color: "var(--text)" }}>{out.length ? out.join(" + ") : "bar only"}</b>{rest > 0 ? `. ${rest} ${unit} per side cannot be loaded with your plates.` : ""}</p>
    </div>
  );
}

/** The exercise order: drag a row by its handle, or use the arrows. A superset moves as one row. */
function OrderSheet({ id, exercises, onClose }: { id: string; exercises: ExLog[]; onClose: () => void }) {
  const st = useStore();
  const grp = runs(exercises);
  const groups = exercises.map((_, i) => i).filter((i) => grp[i].first).map((i) => ({ start: i, size: grp[i].size }));
  const rows = useRef<(HTMLDivElement | null)[]>([]);
  const [drag, setDrag] = useState<{ g: number; dy: number; to: number; h: number } | null>(null);
  const run = useRef<{ y: number; mids: number[]; h: number } | null>(null);
  const begin = (e: React.PointerEvent, g: number) => {
    const rects = rows.current.map((r) => r?.getBoundingClientRect());
    run.current = { y: e.clientY, mids: rects.map((r) => (r ? r.top + r.height / 2 : 0)), h: rects[g]?.height ?? 0 };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setDrag({ g, dy: 0, to: g, h: run.current.h });
  };
  const move = (e: React.PointerEvent) => {
    const r = run.current;
    if (!r || !drag) return;
    const dy = e.clientY - r.y, at = r.mids[drag.g] + dy;
    let to = 0;
    r.mids.forEach((m, k) => { if (k !== drag.g && m < at) to++; });
    setDrag({ ...drag, dy, to });
  };
  const end = () => {
    const d = drag;
    run.current = null;
    setDrag(null);
    if (!d || d.to === d.g) return;
    const order = groups.slice();
    let cur = d.g;
    const dir = d.to > d.g ? 1 : -1;
    while (cur !== d.to) {
      st.moveGroup(id, order.slice(0, cur).reduce((n, x) => n + x.size, 0), dir);
      [order[cur], order[cur + dir]] = [order[cur + dir], order[cur]];
      cur += dir;
    }
  };
  const shift = (k: number) => {
    if (!drag || k === drag.g) return 0;
    if (drag.g < drag.to && k > drag.g && k <= drag.to) return -drag.h;
    if (drag.g > drag.to && k < drag.g && k >= drag.to) return drag.h;
    return 0;
  };
  return (
    <Sheet title="Exercise order" onClose={onClose}>
      <p className="dim small">Do a filler exercise while a machine is taken. Drag a row by its handle to move it. Letters stay as planned, and a superset moves as one.</p>
      <div className="panel list order-list">
        {groups.map(({ start: i, size }, g) => {
          const ex = exercises[i], on = drag?.g === g;
          return (
            <div key={ex.letter + ex.exercise + i} ref={(el) => { rows.current[g] = el; }} className={`row between order-row ${on ? "dragging" : ""}`}
              style={{ padding: 8, transform: on ? `translateY(${drag!.dy}px)` : shift(g) ? `translateY(${shift(g)}px)` : undefined }}>
              <button type="button" className="btn ghost icon sm order-grip" aria-label={`Drag ${ex.exercise} to move it`} onPointerDown={(e) => begin(e, g)} onPointerMove={move} onPointerUp={end} onPointerCancel={end}><GripVertical size={18} /></button>
              <div style={{ minWidth: 0, flex: 1 }}>
                {exercises.slice(i, i + size).map((m) => <div key={m.letter} className="small"><b className="num">{m.letter}</b> {m.exercise}{m.filler ? <span className="faint"> (filler)</span> : null}{m.sets.some((x) => x.done) ? <span className="faint"> (started)</span> : null}</div>)}
              </div>
              <div className="row">
                <button className="btn ghost icon sm act-move" aria-label={`Move ${ex.exercise} up`} disabled={i === 0} onClick={() => st.moveGroup(id, i, -1)}><ChevronUp size={18} /></button>
                <button className="btn ghost icon sm act-move" aria-label={`Move ${ex.exercise} down`} disabled={i + size >= exercises.length} onClick={() => st.moveGroup(id, i, 1)}><ChevronDown size={18} /></button>
              </div>
            </div>
          );
        })}
      </div>
      <button className="btn primary" onClick={onClose}>Done</button>
    </Sheet>
  );
}

function FinishSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const { sessions, muscleOf, finishSession } = useStore();
  const sess = sessions.find((s) => s.id === id)!;
  const muscles = [...new Set(sess.exercises.filter((e) => !e.skipped && working(e.sets).some((s) => s.done || (s.reps ?? 0) > 0)).map((e) => muscleOf(e.exercise)))];
  const [fb, setFb] = useState<Record<string, { pump: number; workload: number }>>(Object.fromEntries(muscles.map((m) => [m, { pump: 1, workload: 1 }])));
  const { bodyweight, settings, split } = useStore();
  const prs = sessionPrs(sess, sessions, bodyweight, { mesoStart: settings.mesoStart, split }, false);
  return (
    <Sheet title="Finish session" onClose={onClose}>
      {prs.length > 0 && <div className="stack"><h3>Records this session</h3>{prs.map((p) => <div key={p.exercise + p.kind} className="row between wrap"><span><b>{p.exercise}</b><div className="faint xs">Set {p.set + 1}: {p.text}</div></span><span className="pill rec">{PR_LABEL[p.kind]}</span></div>)}</div>}
      {muscles.length > 0 && <Fold title="Pump and workload" hint={muscles.map((m) => `${m}: ${pumpLabels[fb[m].pump].toLowerCase()}`).join(", ")} open>
      <p className="dim small">Rate each muscle you trained. Soreness is asked next time you train it, then the app suggests set changes.</p>
      {muscles.map((m) => (
        <div className="fb-row" key={m}>
          <b>{m}</b>
          <div className="stack" style={{ gap: 8 }}>
            <div className="field"><span>Pump</span><Seg full tone={(v) => (v === 0 ? "yel" : "grn")} value={fb[m].pump} label={`${m} pump`} options={pumpLabels.map((l, v) => ({ v, label: l }))} onChange={(v) => setFb({ ...fb, [m]: { ...fb[m], pump: v } })} /></div>
            <div className="field"><span>Workload</span><Seg full tone={(v) => (v === 0 ? "blu" : v === 1 ? "grn" : "red")} value={fb[m].workload} label={`${m} workload`} options={workloadLabels.map((l, v) => ({ v, label: l }))} onChange={(v) => setFb({ ...fb, [m]: { ...fb[m], workload: v } })} /></div>
          </div>
        </div>
      ))}
      </Fold>}
      <button className="btn primary" onClick={() => finishSession(id, fb)}>Save session</button>
    </Sheet>
  );
}
void feedbackDelta; void workedSets; void sorenessLabels; void bestE1rm; void sortSessions;
export type { ExLog };

import { useEffect, useMemo, useRef, useState } from "react";
import { db } from "../db";
import { Combo, Fold, IntBox, lazyPart } from "./common";
import { KindSwitch, MobilityFields, PlanTimer } from "./ExTimer";
import { isMobility } from "../lib/mobility";
import { useAllMuscles } from "./useAllMuscles";

const ExerciseEditor = lazyPart(() => import("./Library").then((m) => m.ExerciseEditor));
import { ArrowDown, ArrowUp, ChevronDown, Copy, Layers, Link2, Plus, SlidersHorizontal, Trash2, Unlink2 } from "lucide-react";
import { joinPrev, linkPrev, muscleColor, prefix, runs } from "../lib/groups";
import { DEFAULT_RIR_TYPES, rirForType } from "../lib/rir";
import { setsForWeek } from "../lib/volplan";
import { useStore } from "../store";
import { buildSplit, TEMPLATES, WEEKDAYS, type Generated, type SplitRow } from "../data/templates";
import { expand, expandLayouts, relabel, sessionBases, syncTwins } from "../lib/expand";
import { convertLayout, layoutDays } from "../lib/calendar";
import type { Meso, PlanItem, PlanSession } from "../types";

const REST = "Rest";
const blank = (): PlanItem => ({ letter: "~", exercise: "", sets: 3, repLo: 8, repHi: 12, rir: 2 });
/** A name for a copy of a session that no other session has: "Upper A copy", then "Upper A copy 2". */
const copyName = (name: string, taken: string[]) => {
  const base = `${(name.trim() || "Session").replace(/ copy( \d+)?$/i, "")} copy`, used = new Set(taken.map((n) => n.trim().toLowerCase()));
  let out = base;
  for (let n = 2; used.has(out.toLowerCase()); n++) out = `${base} ${n}`;
  return out;
};

/** Exercise name field with a solid suggestion list you can walk with the arrow keys. */
export function ExerciseInput({ names, value, onPick }: { names: string[]; value: string; onPick: (v: string) => void }) {
  return <Combo names={names} value={value} onPick={onPick} placeholder="Exercise" label="Exercise" />;
}

/** Edit a list of sessions: names, exercises, sets, rep range and RIR. Used by the program builder and by the plan editor. */
export function SessionsEditor({ sessions, onChange, ramp = true }: { sessions: PlanSession[]; onChange: (s: PlanSession[]) => void; ramp?: boolean }) {
  const names = useStore((s) => Object.keys(s.library).sort());
  const effort = useStore((s) => s.settings.effort ?? "rir");
  const muscleOf = useStore((s) => s.muscleOf);
  const types = useStore((s) => s.settings.rirTypes) ?? DEFAULT_RIR_TYPES;
  const library = useStore((s) => s.library);
  const allMuscles = useAllMuscles();
  const [creating, setCreating] = useState<{ i: number; j: number; name: string } | null>(null);
  /** one session open at a time keeps the page short; an exercise's less used fields open on request */
  const [openAt, setOpenAt] = useState<number | null>(0);
  const [more, setMore] = useState<Set<string>>(new Set());
  const toggleMore = (k: string) => setMore((m) => { const n = new Set(m); if (!n.delete(k)) n.add(k); return n; });
  const setSess = (i: number, fn: (s: PlanSession) => PlanSession) => onChange(sessions.map((s, k) => (k === i ? fn(s) : s)));
  const setItem = (i: number, j: number, patch: Partial<PlanItem>) => setSess(i, (s) => ({ ...s, items: s.items.map((it, k) => (k === j ? { ...it, ...patch } : it)) }));
  const move = (i: number, j: number, d: number) => setSess(i, (s) => { const a = [...s.items]; const t = j + d; if (t < 0 || t >= a.length) return s; [a[j], a[t]] = [a[t], a[j]]; return { ...s, items: relabel(a) }; });
  return (
    <div className="stack-lg">
      {creating && <ExerciseEditor name={null} initialName={creating.name} muscles={allMuscles} onClose={() => setCreating(null)} onSaved={(n) => setItem(creating.i, creating.j, { exercise: n })} />}
      {sessions.map((s, i) => {
        const open = openAt === i;
        const filled = s.items.filter((x) => x.exercise.trim());
        return (
        <section key={i} className="panel stack" style={{ padding: open ? 16 : 0, gap: 12 }}>
          <button className="fold-head" aria-expanded={open} aria-label={`${open ? "Collapse" : "Open"} ${s.name}`} onClick={() => setOpenAt(open ? null : i)} style={open ? { padding: 0, minHeight: 0 } : undefined}>
            <span><b>{s.name || `Session ${i + 1}`}</b><span className="faint xs">{filled.length} {filled.length === 1 ? "exercise" : "exercises"}, {filled.reduce((a, x) => a + x.sets, 0)} sets</span></span>
            <ChevronDown size={18} aria-hidden="true" style={{ transform: open ? "rotate(180deg)" : undefined }} />
          </button>
          {open && <>
          <div className="row between" style={{ gap: 8 }}>
            <input className="input" aria-label={`Session ${i + 1} name`} value={s.name} onChange={(e) => setSess(i, (x) => ({ ...x, name: e.target.value }))} style={{ fontWeight: 700 }} />
            <button className="btn ghost icon sm act-copy" aria-label={`Duplicate ${s.name}`} title={sessions.length >= 7 ? "A program can have up to 7 sessions" : "Duplicate this session"} disabled={sessions.length >= 7}
              onClick={() => { const copy: PlanSession = { ...JSON.parse(JSON.stringify(s)), name: copyName(s.name, sessions.map((x) => x.name)) }; onChange([...sessions.slice(0, i + 1), copy, ...sessions.slice(i + 1)]); setOpenAt(i + 1); }}><Copy size={18} /></button>
            <button className="btn ghost icon sm act-remove-all" aria-label={`Remove ${s.name}`} onClick={() => { onChange(sessions.filter((_, k) => k !== i)); setOpenAt(null); }}><Trash2 size={18} /></button>
          </div>
          <div className="stack" style={{ gap: 12 }}>
            {s.items.map((it, j) => {
              const g = runs(s.items)[j];
              const linked = prefix(it.letter) !== "" && g.pos > 0;
              const joined = linked && g.sub > 0;
              return (
              <div key={j} className="stack" style={{ gap: 8, paddingBottom: 8, borderBottom: "1px solid var(--line)", marginLeft: joined ? 28 : linked ? 14 : 0 }}>
                <div className="row" style={{ gap: 8, flexWrap: "nowrap" }}>
                  <span className="letter" style={{ background: `color-mix(in srgb, ${muscleColor(muscleOf(it.exercise))} 55%, var(--s1))`, color: "#0b0d10", borderColor: muscleColor(muscleOf(it.exercise)) }}>{it.letter === "~" ? "A1" : it.letter}</span>
                  <ExerciseInput names={names} value={it.exercise} onPick={(v) => { const d = library[v]; setItem(i, j, { exercise: v, variant: undefined, ...(d?.rirType && !it.rirType && types.some((t) => t.id === d.rirType) ? { rirType: d.rirType } : {}) }); }} />
                  <button className="btn sm" style={{ flex: "none" }} aria-label="Create a new exercise" onClick={() => setCreating({ i, j, name: it.exercise && !library[it.exercise] ? it.exercise : "" })}><Plus size={16} /></button>
                </div>
                <KindSwitch name={it.exercise} item={{ ...it, kind: it.kind ?? (isMobility(library[it.exercise], undefined) ? "mobility" : "strength") }} onPatch={(p) => setItem(i, j, p)} />
                <div className="row" style={{ gap: 8, alignItems: "end", flexWrap: "wrap" }}>
                  <label className="field" style={{ width: 62 }}><span className="xs">{ramp ? "First wk" : "Sets"}</span><IntBox label="Sets" min={1} max={30} value={it.sets} onCommit={(n) => setItem(i, j, { sets: n ?? it.sets })} /></label>
                  {ramp && <label className="field" style={{ width: 62 }}><span className="xs">Last wk</span><IntBox label="Sets in the last week" empty min={1} max={30} value={it.setsEnd ?? null} onCommit={(n) => setItem(i, j, { setsEnd: n ?? undefined })} /></label>}
                  {!(it.kind ? it.kind === "mobility" : isMobility(library[it.exercise], undefined)) && <>
                  <label className="field" style={{ width: 54 }}><span className="xs">Reps</span><IntBox label="Reps from" empty min={0} max={200} value={it.repLo} onCommit={(n) => setItem(i, j, { repLo: n })} /></label>
                  <label className="field" style={{ width: 54 }}><span className="xs">To</span><IntBox label="Reps to" empty min={0} max={200} value={it.repHi} onCommit={(n) => setItem(i, j, { repHi: n })} /></label>
                  <label className="field" style={{ width: 62 }}><span className="xs">Pause (s)</span><IntBox label="Pause in seconds" empty min={1} max={30} value={it.pause ?? null} onCommit={(n) => setItem(i, j, { pause: n ?? undefined })} /></label>
                  {it.rirType && types.find((t) => t.id === it.rirType)
                    ? <div className="field" style={{ width: 76 }}><span className="xs">{effort.toUpperCase()}</span><div className="input num rir-fixed" aria-label={`${effort.toUpperCase()} follows the type`}>{(() => { const t = types.find((x) => x.id === it.rirType)!; return effort === "rpe" ? `${10 - t.start} to ${10 - t.end}` : `${t.start} to ${t.end}`; })()}</div></div>
                    : <label className="field" style={{ width: 54 }}><span className="xs">{effort.toUpperCase()}</span><IntBox label={effort.toUpperCase()} empty min={0} max={20} value={it.rir} onCommit={(n) => setItem(i, j, { rir: n })} /></label>}
                  </>}
                  <div className="row" style={{ gap: 0, flexWrap: "nowrap", marginLeft: "auto" }}>
                    <button className="btn ghost icon sm" aria-label="More options for this exercise" aria-expanded={more.has(`${i}-${j}`)} onClick={() => toggleMore(`${i}-${j}`)}><SlidersHorizontal size={16} color={linked || it.rirType || it.filler || it.variant || it.timer || it.note ? "var(--accent)" : undefined} /></button>
                    <button className="btn ghost icon sm act-move" aria-label="Move up" disabled={j === 0} onClick={() => move(i, j, -1)}><ArrowUp size={16} /></button>
                    <button className="btn ghost icon sm act-move" aria-label="Move down" disabled={j === s.items.length - 1} onClick={() => move(i, j, 1)}><ArrowDown size={16} /></button>
                    <button className="btn ghost icon sm act-remove" aria-label="Remove exercise" onClick={() => setSess(i, (x) => ({ ...x, items: relabel(x.items.filter((_, k) => k !== j)) }))}><Trash2 size={16} /></button>
                  </div>
                </div>
                {(it.kind ? it.kind === "mobility" : isMobility(library[it.exercise], undefined)) && <MobilityFields name={it.exercise} item={it} onPatch={(p) => setItem(i, j, p)} />}
                {more.has(`${i}-${j}`) && (
                  <div className="row" style={{ gap: 8, alignItems: "end", flexWrap: "wrap" }}>
                    <label className="row" style={{ gap: 8, flex: "1 1 100%" }}><input type="checkbox" checked={!!it.filler} onChange={(e) => setItem(i, j, { filler: e.target.checked || undefined })} /><span className="small"><b>Filler.</b> Can be done early while the planned equipment is taken.</span></label>
                    {j > 0 && <button className="btn sm" aria-pressed={linked} aria-label={linked ? "Remove from superset" : "Superset with the exercise above"} onClick={() => setSess(i, (x) => ({ ...x, items: linkPrev(x.items, j, !linked) }))}>{linked ? <Unlink2 size={16} color="var(--accent)" /> : <Link2 size={16} />}{linked ? "Unlink" : "Superset"}</button>}
                    {j > 0 && <button className="btn sm" aria-pressed={joined} title="Two exercises in one set of a superset, done back to back: A1.1 then A1.2" aria-label={joined ? "Separate from the set above" : "Same set as the exercise above"} onClick={() => setSess(i, (x) => ({ ...x, items: joinPrev(x.items, j, !joined) }))}><Layers size={16} color={joined ? "var(--accent)" : undefined} />{joined ? "Separate set" : "Same set"}</button>}
                    <PlanTimer name={it.exercise} value={it.timer} onChange={(t) => setItem(i, j, { timer: t })} />
                    <label className="field" style={{ flex: "1 1 100%" }}><span className="xs">Note for this exercise</span><input className="input" style={{ textAlign: "left" }} maxLength={500} placeholder="Slow on the way down, stop 1 rep early" value={it.note ?? ""} onChange={(e) => setItem(i, j, { note: e.target.value || undefined })} /></label>
                    {!!library[it.exercise]?.variants?.length && (
                      <label className="field" style={{ flex: "1 1 100%" }}><span className="xs">Variation</span>
                        <select className="input" aria-label="Variation for this exercise" value={it.variant ?? ""} onChange={(e) => setItem(i, j, { variant: e.target.value || undefined })}>
                          <option value="">Same as last time</option>{library[it.exercise].variants!.map((v) => <option key={v.id} value={v.id}>{v.machine}{v.gym ? `, ${v.gym}` : ""}</option>)}</select></label>
                    )}
                    <label className="field" style={{ flex: 1, minWidth: 140 }}><span className="xs">RIR type</span>
                      <select className="input" aria-label="RIR type" value={it.rirType ?? ""} onChange={(e) => setItem(i, j, { rirType: e.target.value || undefined })}>
                        <option value="">Program default</option>{types.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.start} to {t.end})</option>)}</select></label>
                  </div>
                )}
              </div>
              );
            })}
          </div>
          <button className="btn sm" style={{ justifySelf: "start" }} onClick={() => setSess(i, (x) => ({ ...x, items: relabel([...x.items, blank()]) }))}><Plus size={16} /> Add exercise</button>
          </>}
        </section>
        );
      })}
      {sessions.length < 7 && <button className="btn" style={{ justifySelf: "start" }} onClick={() => { onChange([...sessions, { name: `Day ${sessions.length + 1}`, items: [blank()] }]); setOpenAt(sessions.length); }}><Plus size={18} /> Add session</button>}
    </div>
  );
}

/** One row per day of the week, or per day of the cycle: pick which session falls on it, or rest. */
export function SplitEditor({ split, sessions, onChange, cycle }: { split: SplitRow[]; sessions: string[]; onChange: (s: SplitRow[]) => void; /** days in a week when it is not the calendar week: the rows are Day 1, Day 2 ... */ cycle?: number | null }) {
  const days = layoutDays(cycle);
  // a day holds one or more sessions: a strength session and a cardio or mobility one, say
  const groups = days.map((day) => { const g = split.filter((r) => r.day === day); return g.length ? g : [{ day, session: REST, emphasis: "" }]; });
  const used = groups.flat().filter((r) => r.session !== REST).map((r) => r.session);
  const missing = sessions.filter((s) => !used.includes(s));
  const out = (gs: SplitRow[][]) => onChange(gs.flat());
  const edit = (d: number, k: number, p: Partial<SplitRow>) => out(groups.map((g, a) => (a === d ? g.map((r, b) => (b === k ? { ...r, ...p } : r)) : g)));
  const add = (d: number) => out(groups.map((g, a) => (a === d ? [...g, { day: days[d], session: REST, emphasis: "" }] : g)));
  const drop = (d: number, k: number) => out(groups.map((g, a) => (a === d ? g.filter((_, b) => b !== k) : g)));
  return (
    <div className="stack">
      {groups.map((g, d) => g.map((r, k) => (
        <div key={`${days[d]}-${k}`} className="row" style={{ gap: 8, flexWrap: "nowrap" }}>
          <b style={{ width: 92, flex: "none" }}>{k === 0 ? days[d] : ""}</b>
          <select className="input" aria-label={`${days[d]} session${g.length > 1 ? ` ${k + 1}` : ""}`} value={r.session} onChange={(e) => edit(d, k, { session: e.target.value })}>
            <option>{REST}</option>
            {[...new Set([...sessions, r.session])].filter((n) => n !== REST).map((n) => <option key={n}>{n}</option>)}
          </select>
          <input className="input" placeholder="Focus" aria-label={`${days[d]} focus${g.length > 1 ? ` ${k + 1}` : ""}`} value={r.emphasis} onChange={(e) => edit(d, k, { emphasis: e.target.value })} />
          {k > 0
            ? <button className="btn ghost icon sm act-remove" style={{ flex: "none" }} aria-label={`Remove the extra session on ${days[d]}`} onClick={() => drop(d, k)}><Trash2 size={16} /></button>
            : <button className="btn ghost icon sm" style={{ flex: "none" }} aria-label={`Add another session on ${days[d]}`} title="Add another session this day" disabled={g.length >= 3} onClick={() => add(d)}><Plus size={16} /></button>}
        </div>
      )))}
      {missing.length > 0 && <p className="small" style={{ color: "var(--yel)", margin: 0 }}>Not scheduled this week: {missing.join(", ")}.</p>}
    </div>
  );
}

export function SwapPair({ names, rows, onChange }: { names: string[]; rows: SplitRow[]; onChange: (s: SplitRow[]) => void }) {
  const [a, setA] = useState(""); const [b, setB] = useState("");
  const x = a || names[0] || "", y = b || names[1] || "";
  if (names.length < 2) return null;
  const swap = () => onChange(rows.map((r) => (r.session === x ? { ...r, session: y } : r.session === y ? { ...r, session: x } : r)));
  return (
    <div className="stack" style={{ gap: 8 }}>
      <p className="dim small">Swap two sessions on every day below. To alternate the upper days between weeks and keep the lower days as they are, swap Upper A and Upper B.</p>
      <div className="row" style={{ gap: 8, flexWrap: "nowrap" }}>
        <select className="input" aria-label="First session" value={x} onChange={(e) => setA(e.target.value)}>{names.map((n) => <option key={n}>{n}</option>)}</select>
        <select className="input" aria-label="Second session" value={y} onChange={(e) => setB(e.target.value)}>{names.map((n) => <option key={n}>{n}</option>)}</select>
        <button className="btn" style={{ flex: "none" }} disabled={x === y} onClick={swap}>Swap</button>
      </div>
    </div>
  );
}

export const evenSplit = (names: string[]): SplitRow[] => {
  const slots: Record<number, number[]> = { 1: [0], 2: [0, 3], 3: [0, 2, 4], 4: [0, 1, 3, 4], 5: [0, 1, 2, 4, 5], 6: [0, 1, 2, 3, 4, 5], 7: [0, 1, 2, 3, 4, 5, 6] };
  const pos = slots[Math.max(1, Math.min(7, names.length))];
  return WEEKDAYS.map((day, d) => { const k = pos.indexOf(d); return { day, session: k >= 0 ? names[k] : REST, emphasis: "" }; });
};

const Stepper = ({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (n: number) => void }) => (
  <div className="field"><span>{label}</span>
    <div className="row"><button className="btn icon" aria-label={`Fewer ${label}`} disabled={value <= min} onClick={() => onChange(value - 1)}>-</button>
      <b className="num" style={{ minWidth: 28, textAlign: "center", fontSize: "1.3rem" }}>{value}</b>
      <button className="btn icon" aria-label={`More ${label}`} disabled={value >= max} onClick={() => onChange(value + 1)}>+</button></div></div>
);

export interface DraftState { /** when it was last changed, so the newer copy wins between this device and the synced one */ at?: number; name: string; weeks: number; rirStart: number; rirEnd: number; deload: boolean; sessions: PlanSession[]; split: SplitRow[] | null; splitB: SplitRow[] | null; rotate: boolean; flex: boolean; /** days in a week when it is not the calendar week */ cycle?: number | null }

const localKey = (k: string) => `ledger.draft.${k}`;
/** True when an unsaved program draft exists on this device. The synced copy is checked separately with `draftSynced`. */
export const hasLocalDraft = (k: string) => { try { return !!localStorage.getItem(localKey(k)); } catch { return false; } };
export const draftSynced = async (k: string) => !!(await db.kv.get(`draft:${k}`).catch(() => undefined));
/** The newer of the copy on this device and the copy synced from the account, so a draft started on one device opens on another. */
async function loadDraft(k: string): Promise<DraftState | null> {
  let local: DraftState | null = null;
  try { local = JSON.parse(localStorage.getItem(localKey(k)) ?? "null"); } catch { /* unreadable */ }
  const remote = ((await db.kv.get(`draft:${k}`).catch(() => undefined))?.value as DraftState | undefined) ?? null;
  return (remote?.at ?? 0) > (local?.at ?? 0) ? remote : local ?? remote;
}

/** Fully custom program: any sessions, any exercises, any block length. Returns the generated block through onSave. */
export function ProgramBuilder(props: BuilderProps) {
  const [saved, setSaved] = useState<DraftState | null | undefined>(props.draftKey ? undefined : null);
  useEffect(() => { if (props.draftKey) void loadDraft(props.draftKey).then(setSaved); }, [props.draftKey]);
  if (saved === undefined) return <p className="dim small" role="status">Loading</p>;
  return <BuilderForm {...props} saved={saved} />;
}

interface BuilderProps { onSave: (g: (id: string) => Generated) => void | Promise<void>; saveLabel?: string; onCancel?: () => void; initial?: { name: string; sessions: PlanSession[] }; draftKey?: string }
function BuilderForm({ onSave, saveLabel = "Save program", onCancel, initial, draftKey, saved }: BuilderProps & { saved: DraftState | null}) {
  const key = draftKey ? localKey(draftKey) : null;
  const syncKey = draftKey ? `draft:${draftKey}` : null;
  const [restored, setRestored] = useState(!!saved);
  const [name, setName] = useState(saved?.name ?? initial?.name ?? "My program");
  const [weeks, setWeeks] = useState(saved?.weeks ?? 5);
  const [rirStart, setRirStart] = useState(saved?.rirStart ?? 3);
  const [rirEnd, setRirEnd] = useState(saved?.rirEnd ?? 1);
  const [deload, setDeload] = useState(saved?.deload ?? true);
  const [sessions, setSessions] = useState<PlanSession[]>(saved?.sessions ?? initial?.sessions ?? [{ name: "Day 1", items: [blank()] }]);
  const [split, setSplit] = useState<SplitRow[] | null>(saved?.split ?? null);
  const [splitB, setSplitB] = useState<SplitRow[] | null>(saved?.splitB ?? null);
  const [rotate, setRotate] = useState(saved?.rotate ?? false);
  const [flex, setFlex] = useState(saved?.flex ?? false);
  const [cycle, setCycle] = useState<number | null>(saved?.cycle ?? null);
  const closed = useRef(false);
  const base = useRef<string | null>(null);
  useEffect(() => {
    if (!key || !syncKey || closed.current) return;
    const body = { name, weeks, rirStart, rirEnd, deload, sessions, split, splitB, rotate, flex, cycle };
    const sig = JSON.stringify(body);
    if (base.current === null) base.current = sig; // what the form opened with: opening it is not an edit
    if (sig === base.current) return;
    const draft: DraftState = { at: Date.now(), ...body };
    try { localStorage.setItem(key, JSON.stringify(draft)); } catch { /* storage full or blocked */ }
    // the copy that follows you to other devices is written after a pause, so typing does not send a change per key
    const t = setTimeout(() => { if (!closed.current) void db.kv.put({ key: syncKey, value: draft }).catch(() => {}); }, 800);
    return () => clearTimeout(t);
  }, [key, syncKey, saved, name, weeks, rirStart, rirEnd, deload, sessions, split, splitB, rotate, flex, cycle]);
  const dropDraft = () => { closed.current = true; if (key) try { localStorage.removeItem(key); } catch { /* blocked */ } if (syncKey) void db.kv.delete(syncKey).catch(() => {}); };
  const startOver = () => {
    setName(initial?.name ?? "My program"); setWeeks(5); setRirStart(3); setRirEnd(1); setDeload(true); setSessions(initial?.sessions ?? [{ name: "Day 1", items: [blank()] }]);
    setSplit(null); setSplitB(null); setRotate(false); setFlex(false); setCycle(null); setRestored(false);
    closed.current = false;
    base.current = JSON.stringify({ name: initial?.name ?? "My program", weeks: 5, rirStart: 3, rirEnd: 1, deload: true, sessions: initial?.sessions ?? [{ name: "Day 1", items: [blank()] }], split: null, splitB: null, rotate: false, flex: false, cycle: null });
    if (key) try { localStorage.removeItem(key); } catch { /* blocked */ }
    if (syncKey) void db.kv.delete(syncKey).catch(() => {});
  };
  const days = useMemo(() => split ?? (cycle ? convertLayout(evenSplit(sessions.map((s) => s.name)), cycle) : evenSplit(sessions.map((s) => s.name))), [split, sessions, cycle]);
  const changeCycle = (to: number | null) => { setSplit(convertLayout(days, to)); if (splitB) setSplitB(convertLayout(splitB, to)); setCycle(to); };
  const valid = name.trim() && sessions.length > 0 && sessions.every((s) => s.name.trim() && s.items.some((i) => i.exercise.trim())) && new Set(sessions.map((s) => s.name.trim())).size === sessions.length;
  const fromTemplate = (id: string) => {
    const t = TEMPLATES.find((x) => x.id === id);
    if (!t) return;
    const g = buildSplit(t, { freq: 3, upper: 3, lower: 2 }, "tmp");
    setSessions(g.meso.weeks[0].sessions.map((s) => ({ ...s, items: s.items.map((i) => ({ ...i, rir: 2 })) })));
    setSplit(g.split); setName(t.name);
  };
  const submit = () => {
    const clean = sessions.map((s) => ({ ...s, name: s.name.trim() }));
    const fix = (rows: SplitRow[]) => rows.map((r) => ({ ...r, session: clean.some((s) => s.name === r.session.trim()) ? r.session.trim() : REST }));
    const done = (r: void | Promise<void>) => { void Promise.resolve(r).then(dropDraft); return r; };
    if (flex) return done(onSave((id): Generated => ({ meso: { id, name: name.trim(), flexible: true, weeks: expand(clean, weeks, rirStart, rirEnd, deload, useStore.getState().settings.rirTypes ?? DEFAULT_RIR_TYPES) }, split: fix(days), mode: "feedback", effort: "rir" })));
    const second = rotate ? fix(splitB ?? days) : null;
    const g = expandLayouts(clean, weeks, rirStart, rirEnd, deload, fix(days), second, useStore.getState().settings.rirTypes ?? DEFAULT_RIR_TYPES);
    return done(onSave((id): Generated => ({ meso: { id, name: name.trim(), weeks: g.weeks, ...(cycle ? { cycle } : {}) }, split: g.split, mode: "feedback", effort: "rir" })));
  };
  return (
    <div className="stack-lg">
      {restored && <div className="item" role="status"><span className="small">Your unsaved program is back where you left it.</span><button className="btn sm ghost" onClick={startOver}>Start over</button></div>}
      <div className="row" style={{ gap: 12, alignItems: "end", flexWrap: "wrap" }}>
        <label className="field" style={{ flex: "1 1 200px" }}><span>Program name</span><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className="field" style={{ flex: "1 1 200px" }}><span>Template (replaces the sessions)</span>
          <select className="input" value="" onChange={(e) => e.target.value && fromTemplate(e.target.value)}><option value="">Blank</option>{TEMPLATES.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
      </div>
      <div className="stack" style={{ gap: 4 }}><h3>Sessions</h3><p className="dim small">Different sets in First wk and Last wk fill in the weeks between. Leave Last wk empty to keep the same sets.</p></div>
      <SessionsEditor sessions={sessions} onChange={setSessions} />
      <Fold title="Weekly layout" hint={flex ? "Any day, in order" : cycle ? `A week is ${cycle} days` : "Which session falls on which day"}>
      <label className="row" style={{ gap: 8, alignItems: "flex-start" }}><input type="checkbox" checked={flex} onChange={(e) => setFlex(e.target.checked)} /><span className="small"><b>No fixed weekdays.</b> Train the sessions in order on any day. Nothing is placed on the calendar for you.</span></label>
      {!flex && <>
      <p className="dim small">Put the same session on more than one day to repeat it. For upper days that alternate between weeks with lower A and B in every week, lay out week 1 here, turn on the rotation below and swap Upper A and Upper B.</p>
      <label className="field"><span>Length of a week</span>
        <select className="input" value={cycle ?? "w"} onChange={(e) => changeCycle(e.target.value === "w" ? null : Number(e.target.value))}>
          <option value="w">A calendar week, sessions on set weekdays</option>
          {Array.from({ length: 12 }, (_, i) => i + 3).map((n) => <option key={n} value={n}>{n === 7 ? "Every 7 days, not tied to weekdays" : `Every ${n} days, sessions in order`}</option>)}
        </select>
        <span className="faint xs">For a split that does not fit seven days, such as eight days of push, pull, legs and rest. The next week starts the day after the last one.</span>
      </label>
      <SplitEditor split={days} cycle={cycle} sessions={sessions.map((s) => s.name.trim())} onChange={setSplit} />
      <label className="row" style={{ gap: 8 }}><input type="checkbox" checked={rotate} onChange={(e) => { setRotate(e.target.checked); if (e.target.checked && !splitB) setSplitB(days); }} /><span className="small">Use a different layout on even weeks (a two week rotation)</span></label>
      {rotate && <><h3>Even weeks</h3><SwapPair names={sessions.map((s) => s.name.trim()).filter(Boolean)} rows={splitB ?? days} onChange={setSplitB} /><SplitEditor split={splitB ?? days} cycle={cycle} sessions={sessions.map((s) => s.name.trim())} onChange={setSplitB} /></>}
      </>}
      </Fold>
      <h3>Block</h3>
      <div className="row wrap" style={{ gap: 20 }}>
        <Stepper label="Weeks" value={weeks} min={1} max={16} onChange={setWeeks} />
        <Stepper label="First week RIR" value={rirStart} min={0} max={20} onChange={setRirStart} />
        <Stepper label="Last week RIR" value={rirEnd} min={0} max={20} onChange={setRirEnd} />
      </div>
      <label className="row" style={{ gap: 8 }}><input type="checkbox" checked={deload} onChange={(e) => setDeload(e.target.checked)} /><span>Final week is a deload (half the sets, more reps in reserve)</span></label>
      <div className="row">
        <button className="btn primary" disabled={!valid} onClick={() => void submit()}>{saveLabel}</button>
        {onCancel && <button className="btn ghost" onClick={() => { dropDraft(); onCancel(); }}>Cancel</button>}
      </div>
      {!valid && <p className="faint xs">Give every session a unique name and at least one exercise.</p>}
    </div>
  );
}

/** Edits sessions of an existing block. The scope decides how many weeks the change reaches. */
export function MesoEditor({ meso, week, onClose }: { meso: Meso; week: number; onClose: () => void }) {
  const { saveMeso, addLibrary, split, saveSplit } = useStore();
  const original = meso.weeks.find((w) => w.week === week)?.sessions.map((s) => s.name) ?? [];
  const [sessions, setSessions] = useState<PlanSession[]>(() => JSON.parse(JSON.stringify(meso.weeks.find((w) => w.week === week)?.sessions ?? [])));
  const [scope, setScope] = useState<"week" | "from" | "all">("from");
  const original0 = meso.weeks.find((w) => w.week === week)?.sessions ?? [];
  const hasTwins = useMemo(() => { const { baseOf } = sessionBases(original0); return original0.some((s) => baseOf.get(s.name) !== s.name); }, [meso, week]);
  const [keepTwins, setKeepTwins] = useState(true);
  const apply = () => {
    const twinned = keepTwins && hasTwins ? syncTwins(original0, sessions) : { sessions, synced: [] as string[] };
    const clean = twinned.sessions.map((s) => ({ ...s, name: s.name.trim() || "Session", items: relabel(s.items.filter((i) => i.exercise.trim())) }));
    const types = useStore.getState().settings.rirTypes ?? DEFAULT_RIR_TYPES;
    const total = meso.weeks.length, hasDeload = meso.deload !== false;
    const typedRir = <T extends PlanItem>(it: T, wk: number): T => { const t = it.rirType ? types.find((x) => x.id === it.rirType) : undefined; return t ? { ...it, rir: rirForType(t, wk, total, hasDeload) } : it; };
    const inScope = (wk: number) => scope === "all" || (scope === "week" ? wk === week : wk >= week);
    const scoped = meso.weeks.filter((w) => inScope(w.week)).map((w) => w.week);
    const rampSets = (it: PlanItem, wk: number): PlanItem => {
      if (it.setsEnd == null) return it;
      const { setsEnd, ...rest } = it;
      return { ...rest, sets: setsForWeek({ sets: it.sets, setsEnd }, scoped.indexOf(wk) + 1, scoped.length, hasDeload && scoped[scoped.length - 1] === total) };
    };
    const weeks = meso.weeks.map((w) => {
      const hit = inScope(w.week);
      if (!hit) return w;
      // keep each week's own RIR and set count when the exercise already existed there
      return { ...w, sessions: clean.map((s) => ({ ...s, items: s.items.map((it) => { const old = w.sessions.flatMap((x) => x.items).find((o) => o.exercise === it.exercise); const base = w.week === week || !old ? it : { ...it, rir: old.rir, sets: scope === "all" ? old.sets : it.sets }; const r = it.setsEnd != null ? rampSets({ ...base, sets: it.sets, setsEnd: it.setsEnd }, w.week) : base; return typedRir(r, w.week); }) })) };
    });
    addLibrary(clean.flatMap((s) => s.items.map((i) => i.exercise)));
    saveMeso({ ...meso, weeks });
    if (twinned.synced.length) useStore.getState().say(`Also updated ${twinned.synced.join(", ")}, the same session`);
    const ren = new Map(original.map((o, i) => [o, clean[i]?.name]).filter(([o, n]) => n && o !== n) as [string, string][]);
    if (ren.size && meso.id === useStore.getState().settings.activeMeso) saveSplit(split.map((r) => (ren.has(r.session) ? { ...r, session: ren.get(r.session)! } : r)));
    onClose();
  };
  return (
    <div className="stack-lg">
      <p className="dim small">Editing the sessions of week {week}. Adjustments from feedback stay layered on top.</p>
      <div className="field"><span>Apply changes to</span>
        <div className="seg full" role="group" aria-label="Scope">
          {([["week", `Week ${week} only`], ["from", `Week ${week} onward`], ["all", "All weeks"]] as const).map(([v, l]) => <button key={v} aria-pressed={scope === v} onClick={() => setScope(v)}>{l}</button>)}
        </div></div>
      <p className="dim small">To ramp an exercise, give it sets for the first of the weeks you are changing and different sets in the last box. The weeks in between are filled in, and a deload week gets half.</p>
      {hasTwins && <label className="row" style={{ gap: 8, alignItems: "flex-start" }}><input type="checkbox" style={{ marginTop: 4 }} checked={keepTwins} onChange={(e) => setKeepTwins(e.target.checked)} /><span className="small"><b>Keep repeated sessions the same.</b> A session on two days, such as Upper 1 1 and Upper 1 2, gets the change you make to one of them. Untick it to edit them apart.</span></label>}
      <SessionsEditor sessions={sessions} onChange={setSessions} />
      <div className="row"><button className="btn primary" onClick={apply}>Save changes</button><button className="btn ghost" onClick={onClose}>Cancel</button></div>
    </div>
  );
}

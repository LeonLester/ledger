import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { ProgKind } from "../types";
import { PROG_INFO } from "../lib/progression";
import { Copy, Layers, Palette, Plus, Trash2, Wand2, X } from "lucide-react";
import { useStore } from "../store";
import { muscleColor } from "../lib/groups";
import { suggestContrib } from "../lib/muscles";
import { defaultIncrement } from "../lib/math";
import { DEFAULT_RIR_TYPES } from "../lib/rir";
import type { ExerciseDef, MechSpec, Unit } from "../types";
import { DecBox, Seg, Sheet } from "./common";
import { LeverCurves, LeverVideoTool } from "./LeverVideo";
import { VariantList } from "./Machines";
import { MergeVariations } from "./MergeVariations";
import { distFit, extraLoad, r1, trueRes } from "../lib/mech";

const SHARES = [0.25, 0.33, 0.5, 0.75, 1];
const BW_SHARES = [0, 0.25, 0.33, 0.5, 0.65, 0.75, 0.9, 1];
const pct = (n: number) => `${Math.round(n * 100)}%`;
const num = (t: string) => { const n = Number(t.replace(",", ".")); return Number.isFinite(n) ? n : 0; };

const SWATCHES = ["#f4b183", "#ffd966", "#a9d18e", "#8fd3c8", "#9dc3e6", "#8ea8ff", "#c9a0dc", "#f7a8c4", "#ef8a80", "#bfbfbf"];
/** Picks the colour every exercise of one muscle group is drawn with: swatches, any colour, or back to the default. */
function MuscleColour({ muscle, onClose }: { muscle: string; onClose: () => void }) {
  const { settings, setSettings } = useStore();
  const now = muscleColor(muscle), mine = settings.muscleColors?.[muscle];
  const put = (c: string | undefined) => { const next = { ...(settings.muscleColors ?? {}) }; if (c) next[muscle] = c; else delete next[muscle]; setSettings({ muscleColors: Object.keys(next).length ? next : undefined }); };
  return (
    <Sheet title={`Colour: ${muscle}`} onClose={onClose}>
      <p className="dim small">Every exercise with {muscle} as its primary muscle uses this colour in the library, the logger and the plan.</p>
      <div className="row wrap" style={{ gap: 10 }} role="radiogroup" aria-label="Colour">
        {SWATCHES.map((c) => <button key={c} role="radio" aria-checked={now.toLowerCase() === c} aria-label={c} onClick={() => put(c)} style={{ width: 40, height: 40, borderRadius: 8, background: c, border: now.toLowerCase() === c ? "3px solid var(--text)" : "1px solid var(--line)" }} />)}
      </div>
      <label className="field"><span>Any colour</span><input type="color" aria-label="Pick any colour" value={/^#[0-9a-f]{6}$/i.test(now) ? now : "#d5a6bd"} onChange={(e) => put(e.target.value)} style={{ width: 64, height: 40, padding: 0, background: "none", border: "1px solid var(--line)", borderRadius: 8 }} /></label>
      {mine && <button className="btn sm ghost" style={{ justifySelf: "start" }} onClick={() => put(undefined)}>Use the default colour</button>}
      <button className="btn primary" onClick={onClose}>Done</button>
    </Sheet>
  );
}

/** true from this width up, where the library table can be edited in place */
const useDesktop = () => {
  const q = typeof matchMedia === "undefined" ? null : matchMedia("(min-width: 960px)");
  const [w, setW] = useState(!!q?.matches);
  useEffect(() => { if (!q) return; const on = () => setW(q.matches); q.addEventListener("change", on); return () => q.removeEventListener("change", on); }, [q]);
  return w;
};

/** A table cell you type in: it saves when you leave it or press Enter, and Escape puts the old value back. */
function EditCell({ value, label, list, numeric, onCommit }: { value: string; label: string; list?: string; numeric?: boolean; onCommit: (v: string) => void }) {
  const [t, setT] = useState(value);
  const undo = useRef(false);
  useEffect(() => { setT(value); }, [value]);
  return <input className="lib-cell" aria-label={label} list={list} inputMode={numeric ? "decimal" : undefined} value={t} onChange={(e) => setT(e.target.value)}
    onBlur={() => { if (undo.current) { undo.current = false; setT(value); return; } const v = t.trim(); if (v !== value) onCommit(v); else setT(value); }}
    onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); else if (e.key === "Escape") { undo.current = true; e.currentTarget.blur(); } }} />;
}

/** The exercise library: one row per exercise, grouped by the muscle that limits it. Tap a row to edit everything about it. */
export function Library() {
  const { library, suggestAllContrib, say, setExercise } = useStore();
  const [q, setQ] = useState("");
  const [muscle, setMuscle] = useState("all");
  const [edit, setEdit] = useState<string | "new" | null>(null);
  const [colouring, setColouring] = useState<string | null>(null);
  const [merging, setMerging] = useState(false);
  const desk = useDesktop();
  const muscles = useMemo(() => [...new Set(Object.values(library).flatMap((d) => [d.muscle, ...Object.keys(d.contrib ?? {})]))].sort(), [library]);
  const primaries = useMemo(() => [...new Set(Object.values(library).map((d) => d.muscle))].sort(), [library]);
  const groups = useMemo(() => {
    const out = new Map<string, ExerciseDef[]>();
    for (const d of Object.values(library).sort((a, b) => a.name.localeCompare(b.name))) {
      if (muscle !== "all" && d.muscle !== muscle) continue;
      if (q && !d.name.toLowerCase().includes(q.toLowerCase())) continue;
      out.set(d.muscle, [...(out.get(d.muscle) ?? []), d]);
    }
    return [...out.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [library, q, muscle]);
  const count = groups.reduce((a, [, l]) => a + l.length, 0);
  const hits = (d: ExerciseDef) => Object.entries(d.contrib ?? {}).map(([m, f]) => `${m} ${pct(f)}`).join(", ");
  const extras = (d: ExerciseDef) => [d.uni ? "one side" : "", d.bwf ? `+${pct(d.bwf)} BW` : "", d.base ? `base ${d.base} kg` : ""].filter(Boolean).join(", ");
  return (
    <section className="panel stack" style={{ padding: 10 }}>
      <div className="row between"><h3>Exercise library</h3><button className="btn sm" onClick={() => setEdit("new")}><Plus size={16} /> Add</button></div>
      <p className="dim small">Each exercise has a primary muscle, the one that fails first, and secondary muscles that earn a share of each set toward their weekly volume. {desk ? "Change the muscle, sides, unit, step, bodyweight share and base weight right in the table. Click a name or the muscles it also hits for everything else." : "Tap an exercise to edit it."}</p>
      <div className="row" style={{ flexWrap: "nowrap" }}>
        <input className="input" placeholder="Find an exercise" aria-label="Find an exercise" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="input" style={{ width: 150, flex: "none" }} aria-label="Primary muscle filter" value={muscle} onChange={(e) => setMuscle(e.target.value)}>
          <option value="all">All muscles</option>{primaries.map((m) => <option key={m}>{m}</option>)}
        </select>
      </div>
      <datalist id="lib-muscles">{primaries.map((m) => <option key={m} value={m} />)}</datalist>
      <div className="lib-scroll" tabIndex={0} aria-label="Exercise library table">
        <table className={`lib ${desk ? "lib-wide" : ""}`}>
          {desk
            ? <thead><tr><th className="lib-n">Exercise</th><th>Primary muscle</th><th>Sides</th><th>Unit</th><th>Step</th><th>Bodyweight</th><th>Base kg</th><th>Also hits</th></tr></thead>
            : <thead><tr><th className="lib-n">Exercise</th><th>Also hits</th><th>Load</th></tr></thead>}
          <tbody>
            {groups.map(([m, list]) => [
              <tr key={`h-${m}`} className="lib-h" style={{ "--mc": muscleColor(m) } as CSSProperties}><td colSpan={desk ? 8 : 3}><span className="sw" /><b>{m}</b> <span className="faint xs">{list.length}</span> <button className="btn ghost icon sm" style={{ verticalAlign: "middle" }} aria-label={`Change the colour of ${m}`} title="Change colour" onClick={() => setColouring(m)}><Palette size={15} /></button></td></tr>,
              ...list.map((d) => (
                desk ? (
                <tr key={d.name} className="lib-row lib-edit" style={{ "--mc": muscleColor(d.muscle) } as CSSProperties}>
                  <td className="lib-n"><button className="lib-open" aria-label={`Edit all of ${d.name}`} title="Open every setting" onClick={() => setEdit(d.name)}>{d.name}{d.guessed && <span className="pill warn" style={{ marginLeft: 8 }}>?</span>}</button></td>
                  <td><EditCell value={d.muscle} label={`${d.name}, primary muscle`} list="lib-muscles" onCommit={(v) => { if (!v) { say("An exercise needs a primary muscle"); return; } setExercise(d.name, { muscle: v }); }} /></td>
                  <td><select className="lib-cell" aria-label={`${d.name}, sides`} value={d.uni ? "uni" : "both"} onChange={(e) => setExercise(d.name, { uni: e.target.value === "uni" || undefined })}><option value="both">Both</option><option value="uni">One side</option></select></td>
                  <td><select className="lib-cell" aria-label={`${d.name}, unit`} value={d.unit} onChange={(e) => { const unit = e.target.value as Unit; setExercise(d.name, { unit, ...(d.increment === defaultIncrement(d.unit) ? { increment: defaultIncrement(unit) } : {}) }); }}><option>kg</option><option>lb</option><option>pin</option></select></td>
                  <td><EditCell numeric value={String(d.increment ?? "")} label={`${d.name}, load step`} onCommit={(v) => setExercise(d.name, { increment: num(v) > 0 ? num(v) : defaultIncrement(d.unit) })} /></td>
                  <td><select className="lib-cell" aria-label={`${d.name}, share of bodyweight`} value={BW_SHARES.includes(d.bwf ?? 0) ? d.bwf ?? 0 : 0} onChange={(e) => setExercise(d.name, { bwf: Number(e.target.value) || undefined })}>{BW_SHARES.map((v) => <option key={v} value={v}>{v === 0 ? "None" : pct(v)}</option>)}</select></td>
                  <td><EditCell numeric value={d.base ? String(d.base) : ""} label={`${d.name}, base weight in kg`} onCommit={(v) => setExercise(d.name, { base: num(v) > 0 ? num(v) : undefined })} /></td>
                  <td className="lib-txt"><button className="lib-hits" onClick={() => setEdit(d.name)} aria-label={`Edit the muscles ${d.name} also hits`}>{hits(d) || <span className="faint">only {d.muscle}</span>}</button></td>
                </tr>
                ) : (
                <tr key={d.name} className="lib-row" style={{ "--mc": muscleColor(d.muscle) } as CSSProperties} onClick={() => setEdit(d.name)}>
                  <td className="lib-n"><button className="lib-open" aria-label={`Edit ${d.name}`}>{d.name}{d.guessed && <span className="pill warn" style={{ marginLeft: 8 }}>?</span>}</button></td>
                  <td className="lib-txt">{hits(d) || <span className="faint">only {d.muscle}</span>}</td>
                  <td className="lib-txt">{d.unit}{d.increment ? `, step ${d.increment}` : ""}{extras(d) ? `, ${extras(d)}` : ""}</td>
                </tr>
                )
              )),
            ])}
          </tbody>
        </table>
        {count === 0 && <p className="dim small" style={{ padding: 16 }}>No exercises match.</p>}
      </div>
      <div className="item">
        <span className="faint xs">{count} exercises. A ? marks a guessed muscle.</span>
        <button className="btn sm" onClick={() => say(`Added contributors to ${suggestAllContrib()} exercises`)}><Wand2 size={16} /> Suggest contributors</button>
        <button className="btn sm" onClick={() => setMerging(true)}><Layers size={16} /> Merge into variations</button>
      </div>
      {merging && <MergeVariations onClose={() => setMerging(false)} />}
      {colouring && <MuscleColour muscle={colouring} onClose={() => setColouring(null)} />}
      {edit && <ExerciseEditor key={edit} name={edit === "new" ? null : edit} muscles={muscles} onClose={() => setEdit(null)} onDuplicate={(n) => setEdit(n)} />}
    </section>
  );
}

export function ExerciseEditor({ name, muscles, onClose, initialName, onSaved, onDuplicate }: { name: string | null; muscles: string[]; onClose: () => void; initialName?: string; onSaved?: (name: string) => void; onDuplicate?: (name: string) => void }) {
  const { library, setExercise, removeExercise, renameExercise, say } = useStore();
  const def = name ? library[name] : undefined;
  const [f, setF] = useState({
    name: def?.name ?? initialName ?? "", muscle: def?.muscle ?? "", unit: (def?.unit ?? "kg") as Unit, step: String(def?.increment ?? 2.5),
    bwf: def?.bwf ?? 0, base: def?.base ? String(def.base) : "", note: def?.note ?? "", rirType: def?.rirType ?? "", uni: !!def?.uni,
  });
  const [pg, setPg] = useState<{ kind: ProgKind; hold: number; step: number | null; maxSets: number | null; pct: number; ref: number | null; per: number }>({ kind: def?.prog?.kind ?? "double", hold: def?.prog?.hold ?? 3, step: def?.prog?.step ?? null, maxSets: def?.prog?.maxSets ?? null, pct: def?.prog?.pct ?? 75, ref: def?.prog?.ref ?? null, per: def?.prog?.pctPerRep ?? 1 });
  const [mode, setMode] = useState<"none" | "dist" | "arm">(def?.ma ? def.ma.kind ?? "dist" : def?.lever ? "arm" : "none");
  const [ma, setMa] = useState({ dxVer: def?.ma?.dxVer ?? def?.lever?.loadArm ?? 0, dx: def?.ma?.dx ?? def?.lever?.userArm ?? 0 });
  const bwNow = useStore.getState().extrasOf(name ?? "").bw ?? (useStore.getState().bodyweight.length ? [...useStore.getState().bodyweight].sort((x, y) => x.date.localeCompare(y.date)).slice(-1)[0].kg : 0);
  const [probe, setProbe] = useState(100);
  const [video, setVideo] = useState(false);
  const [meas, setMeas] = useState<MechSpec | null>(def?.ma?.prof ? def.ma : null);
  const extra = extraLoad({ base: num(f.base) || 0, bwf: f.bwf, bw: bwNow, unit: f.unit });
  const types = useStore.getState().settings.rirTypes ?? DEFAULT_RIR_TYPES;
  const [rows, setRows] = useState<{ m: string; f: number }[]>(Object.entries(def?.contrib ?? {}).map(([m, v]) => ({ m, f: v })));
  const setRow = (i: number, p: Partial<{ m: string; f: number }>) => setRows(rows.map((r, k) => (k === i ? { ...r, ...p } : r)));
  const save = () => {
    const nm = f.name.trim();
    if (!nm) { say("Give the exercise a name"); return; }
    if (!f.muscle.trim()) { say("Pick the primary muscle"); return; }
    let key = name ?? nm;
    if (name && nm !== name) {
      if (library[nm] && !confirm(`${nm} already exists. Merge ${name} into it? Plans and logs are moved over.`)) return;
      renameExercise(name, nm); key = nm;
    } else if (!name && library[nm]) { say("That exercise exists already"); return; }
    const contrib = Object.fromEntries(rows.filter((r) => r.m.trim() && r.m.trim() !== f.muscle.trim() && r.f > 0).map((r) => [r.m.trim(), r.f]));
    setExercise(key, {
      muscle: f.muscle.trim(), unit: f.unit, increment: num(f.step) || defaultIncrement(f.unit),
      contrib: Object.keys(contrib).length ? contrib : undefined, bwf: f.bwf || undefined, base: num(f.base) || undefined, note: f.note.trim() || undefined, rirType: f.rirType || undefined, uni: f.uni || undefined,
      ma: mode !== "none" && distFit(ma) ? { dxVer: ma.dxVer, dx: ma.dx, kind: mode, ...(meas && meas.dxVer === ma.dxVer && meas.dx === ma.dx ? { prof: meas.prof, joints: meas.joints, at: meas.at } : {}) } : undefined,
      lever: undefined,
      prog: pg.kind === "double" ? undefined : { kind: pg.kind, ...(pg.kind === "step" ? { hold: pg.hold, step: pg.step ?? undefined } : {}), ...(pg.kind === "triple" && pg.maxSets ? { maxSets: pg.maxSets } : {}), ...(pg.kind === "amrap" ? { pctPerRep: pg.per } : {}), ...(pg.kind === "pct" ? { pct: pg.pct, ref: pg.ref ?? undefined } : {}) },
    });
    say(name ? "Saved" : `${nm} added`); onSaved?.(key); onClose();
  };
  return (
    <Sheet title={name ? "Edit exercise" : "New exercise"} onClose={onClose}>
      <div className="stack">
        <label className="field"><span>Name</span><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
        <datalist id="ed-muscles">{muscles.map((m) => <option key={m} value={m} />)}</datalist>
        <label className="field"><span>Primary muscle (the one that fails first)</span><input className="input" list="ed-muscles" value={f.muscle} onChange={(e) => setF({ ...f, muscle: e.target.value })} /></label>

        <div className="stack" style={{ gap: 8 }}>
          <div className="row between"><b>Also hits</b>
            <button className="btn ghost sm" onClick={() => { const s = suggestContrib(f.name, f.muscle); if (s) setRows(Object.entries(s).map(([m, v]) => ({ m, f: v }))); else say("No suggestion for this name"); }}><Wand2 size={16} /> Suggest</button></div>
          <p className="faint xs">Muscles that come close to failure when the primary one fails. The share is how much of a set counts toward that muscle's weekly volume.</p>
          {rows.map((r, i) => (
            <div key={i} className="row" style={{ flexWrap: "nowrap", gap: 8 }}>
              <input className="input" list="ed-muscles" aria-label="Contributing muscle" placeholder="Muscle" value={r.m} onChange={(e) => setRow(i, { m: e.target.value })} />
              <select className="input" style={{ width: 84, flex: "none" }} aria-label="Share of a set" value={SHARES.includes(r.f) ? r.f : 0.5} onChange={(e) => setRow(i, { f: Number(e.target.value) })}>{SHARES.map((v) => <option key={v} value={v}>{pct(v)}</option>)}</select>
              <button className="btn ghost icon sm" aria-label="Remove muscle" onClick={() => setRows(rows.filter((_, k) => k !== i))}><X size={16} /></button>
            </div>
          ))}
          <button className="btn sm" style={{ justifySelf: "start" }} onClick={() => setRows([...rows, { m: "", f: 0.5 }])}><Plus size={16} /> Add muscle</button>
        </div>

        <div className="field"><span>Sides</span>
          <Seg full value={f.uni ? "uni" : "both"} label="Sides" options={[{ v: "both" as const, label: "Both together" }, { v: "uni" as const, label: "One side at a time" }]} onChange={(v) => setF({ ...f, uni: v === "uni" })} />
          <span className="faint xs">One side at a time logs the reps of the left and the right side for each set, and which side went first. Single-arm rows and split squats are examples.</span>
        </div>
        <label className="field"><span>Default RIR type</span><select className="input" value={f.rirType} onChange={(e) => setF({ ...f, rirType: e.target.value })}><option value="">None</option>{types.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.start} to {t.end})</option>)}</select></label>
        <div className="row" style={{ flexWrap: "nowrap" }}>
          <label className="field" style={{ width: 90 }}><span>Unit</span><select className="input" value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value as Unit })}><option>kg</option><option>lb</option><option>pin</option></select></label>
          <label className="field" style={{ flex: 1 }}><span>Load step</span><input className="input num" inputMode="decimal" value={f.step} onChange={(e) => setF({ ...f, step: e.target.value })} /></label>
        </div>

        <div className="stack" style={{ gap: 8 }}>
          <label className="field"><span>Load progression</span>
            <select className="input" value={pg.kind} onChange={(e) => setPg({ ...pg, kind: e.target.value as ProgKind })}>{(Object.keys(PROG_INFO) as ProgKind[]).map((k) => <option key={k} value={k}>{PROG_INFO[k].label}</option>)}</select>
            <span className="faint xs" style={{ fontWeight: 400 }}>{PROG_INFO[pg.kind].text} The next weight is filled in when you start the session.</span>
          </label>
          {pg.kind === "step" && (
            <div className="row wrap">
              <label className="field" style={{ flex: "1 1 130px" }}><span>Sessions on each load</span><DecBox value={pg.hold} min={1} max={20} label="Sessions to hold each load" onCommit={(n) => setPg({ ...pg, hold: Math.round(n ?? 3) })} /></label>
              <label className="field" style={{ flex: "1 1 130px" }}><span>Step size ({f.unit})</span><DecBox value={pg.step} empty min={0.25} max={100} label="Load added per step" onCommit={(n) => setPg({ ...pg, step: n })} /></label>
            </div>
          )}
          {pg.kind === "amrap" && <label className="field"><span>Percent added per extra rep</span><DecBox value={pg.per} min={0.1} max={10} label="Percent added per rep over the planned reps" onCommit={(n) => setPg({ ...pg, per: n ?? 1 })} /><span className="faint xs" style={{ fontWeight: 400 }}>Planned reps are the low end of the plan's rep range. The new load is rounded to the load step.</span></label>}
          {pg.kind === "triple" && <label className="field"><span>Most sets before adding load</span><DecBox value={pg.maxSets} empty min={1} max={12} label="Most sets" onCommit={(n) => setPg({ ...pg, maxSets: n == null ? null : Math.round(n) })} /><span className="faint xs" style={{ fontWeight: 400 }}>Blank: two more than the planned sets.</span></label>}
          {pg.kind === "pct" && (
            <div className="row wrap">
              <label className="field" style={{ flex: "1 1 130px" }}><span>Percent of 1RM</span><DecBox value={pg.pct} min={10} max={110} label="Percent of the reference 1RM" onCommit={(n) => setPg({ ...pg, pct: n ?? 75 })} /></label>
              <label className="field" style={{ flex: "1 1 130px" }}><span>Reference 1RM ({f.unit})</span><DecBox value={pg.ref} empty min={1} max={2000} label="Reference one rep max" onCommit={(n) => setPg({ ...pg, ref: n })} /></label>
              <span className="faint xs" style={{ flexBasis: "100%" }}>Leave the 1RM blank to use your best estimate from the log.</span>
            </div>
          )}
        </div>

        <div className="stack" style={{ gap: 8 }}>
          <b>Body and machine load</b>
          <label className="field"><span>Bodyweight counts as</span>
            <select className="input" value={f.bwf} onChange={(e) => setF({ ...f, bwf: Number(e.target.value) })}>{BW_SHARES.map((v) => <option key={v} value={v}>{v === 0 ? "Nothing" : pct(v) + " of bodyweight"}</option>)}</select></label>
          <label className="field"><span>Weight of the machine or implement, in kg</span><input className="input num" inputMode="decimal" placeholder="0" value={f.base} onChange={(e) => setF({ ...f, base: e.target.value })} /></label>
          <p className="faint xs">What you log in a session is added to these. For an assisted pull-up, log the assistance as a negative weight such as -20 in the weight cell. Estimated 1RM, records and tonnage use the total.</p>
        </div>

        <div className="stack" style={{ gap: 8 }}>
          <b>True resistance</b>
          <p className="faint xs">Machines rarely load you with the weight you log. Enter how the load moves and the logger shows the real resistance next to the weight. The machine weight and bodyweight share above are always counted.</p>
          <Seg full value={mode} onChange={setMode} label="True resistance method" options={[{ v: "none", label: "Off" }, { v: "dist", label: "Distances" }, { v: "arm", label: "Lever arms" }]} />
          {mode !== "none" && (
            <>
              <div className="row wrap">
                <label className="field" style={{ flex: "1 1 130px" }}><span>{mode === "dist" ? "Load rises (vertical)" : "Pivot to plates"}</span><DecBox value={ma.dxVer || null} empty min={0.1} max={10000} label={mode === "dist" ? "Vertical distance the load moves" : "Distance from pivot to the plates"} onCommit={(n) => setMa({ ...ma, dxVer: n ?? 0 })} /></label>
                <label className="field" style={{ flex: "1 1 130px" }}><span>{mode === "dist" ? "Your limb travels" : "Pivot to handle or pad"}</span><DecBox value={ma.dx || null} empty min={0.1} max={10000} label={mode === "dist" ? "Distance your limb or body moves" : "Distance from pivot to the handle"} onCommit={(n) => setMa({ ...ma, dx: n ?? 0 })} /></label>
              </div>
              <p className="faint xs">{mode === "dist"
                ? "Measure both over the same rep, in any unit. A 45 degree leg press: the sled travels 100 cm and rises 71 cm, so 100 kg feels like 71 kg."
                : "Measure both from the pivot, in any unit. It is the same ratio as the distances: plates 120 cm out and handle 80 cm out means 1.5 kg at the handle per kg of plates, with the arm level. For the change through the arc, use Machines."}</p>
            </>
          )}
          <button className="btn" onClick={() => setVideo(!video)}>{video ? "Close video measure" : "Measure from video"}</button>
          {video && <LeverVideoTool onApply={(m) => { setMode("dist"); setMa({ dxVer: m.dxVer, dx: m.dx }); setMeas(m); setVideo(false); say("Curves filled in. Save the exercise to keep them."); }} />}
          {meas && !video && meas.dxVer === ma.dxVer && meas.dx === ma.dx && <LeverCurves ma={meas} plates={probe} />}
          {(mode !== "none" && distFit(ma) || extra !== 0) && (
            <div className="row" style={{ alignItems: "end" }}>
              <label className="field" style={{ width: 110 }}><span>Weight ({f.unit})</span><DecBox value={probe} min={-500} max={2000} label="Example weight" onCommit={(n) => setProbe(n ?? 100)} /></label>
              <p className="small" style={{ paddingBottom: 12 }}>feels like <b className="num">{r1(trueRes(distFit(mode === "none" ? undefined : ma) ?? { a: 1, b: 0 }, probe, extra))} {f.unit}</b></p>
            </div>
          )}
        </div>


        {name ? <VariantList exercise={name} /> : <p className="faint xs">Save the exercise first, then add the machines and gyms you use for it.</p>}

        <label className="field"><span>Note shown every time you log this exercise</span><textarea className="input" style={{ minHeight: 84, padding: 8 }} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="Seat setting, grip, pin position" /></label>

        <button className="btn primary" onClick={save}>{name ? "Save" : "Add to library"}</button>
        {name && Object.keys(library).length > 1 && (
          <label className="field"><span>Same exercise as another one? Merge into</span>
            <select className="input" value="" onChange={(e) => { const to = e.target.value; if (to && confirm(`Merge ${name} into ${to}? Plans and logs move to ${to}, and ${name} leaves the library.`)) { renameExercise(name, to); say(`${name} merged into ${to}`); onClose(); } }}>
              <option value="">Choose an exercise</option>
              {Object.keys(library).filter((k) => k !== name).sort().map((k) => <option key={k} value={k}>{k}</option>)}
            </select>
          </label>
        )}
        {name && def && onDuplicate && <button className="btn" onClick={() => {
          let k = 1; while (library[`${name} (${k})`]) k++;
          const copy = `${name} (${k})`; setExercise(copy, { ...def, name: copy }); say(`Duplicated as ${copy}. Rename it to tell the machines apart.`); onDuplicate(copy);
        }}><Copy size={16} /> Duplicate</button>}
        {name && <button className="btn danger" onClick={() => confirm(`Remove ${name} from the library? Logged history is kept.`) && (removeExercise(name), onClose())}><Trash2 size={16} /> Remove from library</button>}
      </div>
    </Sheet>
  );
}

/** every muscle name in the library, primary or contributing, for pickers */

import { useMemo, useState } from "react";
import { Plus, X } from "lucide-react";
import { useStore } from "../store";
import { ALL_MUSCLES } from "../data/muscleCatalog";
import { applyBatch, type BatchPatch } from "../lib/libedit";
import type { Unit } from "../types";
import { Combo, Sheet } from "./common";

const SHARES = [0.25, 0.33, 0.5, 0.75, 1];
const BW_SHARES = [0, 0.25, 0.33, 0.5, 0.65, 0.75, 0.9, 1];
const pct = (n: number) => `${Math.round(n * 100)}%`;
const num = (t: string) => { const n = Number(t.replace(",", ".")); return Number.isFinite(n) ? n : 0; };

/** every muscle on offer: the full catalogue plus any the library already uses or the lifter typed */
export function useMuscleNames(): string[] {
  const library = useStore((s) => s.library);
  return useMemo(() => {
    const out = new Set(ALL_MUSCLES);
    for (const d of Object.values(library)) { if (d.muscle && d.muscle !== "Unknown") out.add(d.muscle); for (const m of Object.keys(d.contrib ?? {})) out.add(m); }
    return [...out];
  }, [library]);
}

type SecMode = "leave" | "add" | "replace" | "remove" | "clear" | "suggest";

/** Change one thing on many exercises at once. Everything starts on "Leave as is". */
export function BatchEdit({ names, onClose, onDone }: { names: string[]; onClose: () => void; onDone: (text: string, undo: () => void) => void }) {
  const { editExercises } = useStore();
  const muscles = useMuscleNames();
  const [muscle, setMuscle] = useState("");
  const [mode, setMode] = useState<SecMode>("leave");
  const [rows, setRows] = useState<{ m: string; f: number }[]>([{ m: "", f: 0.5 }]);
  const [sides, setSides] = useState<"leave" | "both" | "uni">("leave");
  const [unit, setUnit] = useState<"leave" | Unit>("leave");
  const [step, setStep] = useState("");
  const [bw, setBw] = useState("leave");
  const [base, setBase] = useState("");
  const [rest, setRest] = useState("");
  const setRow = (i: number, p: Partial<{ m: string; f: number }>) => setRows(rows.map((r, k) => (k === i ? { ...r, ...p } : r)));

  const patch: BatchPatch = {
    ...(muscle.trim() ? { muscle: muscle.trim() } : {}),
    ...(mode !== "leave" && (mode === "clear" || mode === "suggest" || rows.some((r) => r.m.trim())) ? { secondary: { mode, rows } } : {}),
    ...(sides !== "leave" ? { uni: sides === "uni" } : {}),
    ...(unit !== "leave" ? { unit } : {}),
    ...(num(step) > 0 ? { increment: num(step) } : {}),
    ...(bw !== "leave" ? { bwf: Number(bw) } : {}),
    ...(base.trim() ? { base: num(base) } : {}),
    ...(rest.trim() ? { rest: Math.round(num(rest)) } : {}),
  };
  const changes = Object.keys(patch).length;
  const apply = () => {
    const r = editExercises(names, (d) => applyBatch(d, patch));
    onDone(`Changed ${r.count} exercise${r.count === 1 ? "" : "s"}`, r.undo);
    onClose();
  };
  const withShare = mode === "add" || mode === "replace";
  return (
    <Sheet title={`Edit ${names.length} exercise${names.length === 1 ? "" : "s"}`} onClose={onClose}>
      <div className="stack">
        <p className="faint xs">{names.slice(0, 6).join(", ")}{names.length > 6 ? ` and ${names.length - 6} more` : ""}. Only the fields you change are touched. You can undo right after.</p>
        <label className="field"><span>Primary muscle</span><Combo names={muscles} label="Primary muscle for all" placeholder="Leave as is" value={muscle} onPick={setMuscle} max={12} /></label>

        <div className="stack" style={{ gap: 8 }}>
          <label className="field"><span>Also hits</span>
            <select className="input" aria-label="What to do with the muscles it also hits" value={mode} onChange={(e) => setMode(e.target.value as SecMode)}>
              <option value="leave">Leave as is</option><option value="add">Add these muscles</option><option value="replace">Replace with these muscles</option>
              <option value="remove">Take these muscles off</option><option value="clear">Clear them all</option><option value="suggest">Suggest the usual ones for each name</option>
            </select></label>
          {(withShare || mode === "remove") && rows.map((r, i) => (
            <div key={i} className="row" style={{ flexWrap: "nowrap", gap: 8 }}>
              <Combo names={muscles} label="Muscle" placeholder="Muscle" value={r.m} onPick={(v) => setRow(i, { m: v })} max={12} />
              {withShare && <select className="input" style={{ width: 84, flex: "none" }} aria-label="Share of a set" value={SHARES.includes(r.f) ? r.f : 0.5} onChange={(e) => setRow(i, { f: Number(e.target.value) })}>{SHARES.map((v) => <option key={v} value={v}>{pct(v)}</option>)}</select>}
              <button className="btn ghost icon sm" aria-label="Remove muscle" onClick={() => setRows(rows.length > 1 ? rows.filter((_, k) => k !== i) : [{ m: "", f: 0.5 }])}><X size={16} /></button>
            </div>
          ))}
          {(withShare || mode === "remove") && <button className="btn sm" style={{ justifySelf: "start" }} onClick={() => setRows([...rows, { m: "", f: 0.5 }])}><Plus size={16} /> Add muscle</button>}
        </div>

        <div className="row wrap" style={{ gap: 10 }}>
          <label className="field" style={{ flex: "1 1 130px" }}><span>Sides</span><select className="input" value={sides} onChange={(e) => setSides(e.target.value as typeof sides)}><option value="leave">Leave as is</option><option value="both">Both together</option><option value="uni">One side at a time</option></select></label>
          <label className="field" style={{ flex: "1 1 110px" }}><span>Unit</span><select className="input" value={unit} onChange={(e) => setUnit(e.target.value as typeof unit)}><option value="leave">Leave as is</option><option value="kg">kg</option><option value="lb">lb</option><option value="pin">pin</option></select></label>
          <label className="field" style={{ flex: "1 1 130px" }}><span>Bodyweight share</span><select className="input" value={bw} onChange={(e) => setBw(e.target.value)}><option value="leave">Leave as is</option>{BW_SHARES.map((v) => <option key={v} value={v}>{v === 0 ? "None" : pct(v)}</option>)}</select></label>
        </div>
        <div className="row wrap" style={{ gap: 10 }}>
          <label className="field" style={{ flex: "1 1 110px" }}><span>Load step</span><input className="input" inputMode="decimal" placeholder="Leave as is" value={step} onChange={(e) => setStep(e.target.value)} /></label>
          <label className="field" style={{ flex: "1 1 110px" }}><span>Base weight, kg</span><input className="input" inputMode="decimal" placeholder="Leave as is, 0 clears" value={base} onChange={(e) => setBase(e.target.value)} /></label>
          <label className="field" style={{ flex: "1 1 110px" }}><span>Rest, seconds</span><input className="input" inputMode="numeric" placeholder="Leave as is, 0 clears" value={rest} onChange={(e) => setRest(e.target.value)} /></label>
        </div>
        <button className="btn primary" disabled={!changes} onClick={apply}>{changes ? `Apply to ${names.length}` : "Change a field to apply"}</button>
      </div>
    </Sheet>
  );
}

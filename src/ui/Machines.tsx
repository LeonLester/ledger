import { useMemo, useState } from "react";
import { Pencil, Plus, Trash2, X } from "lucide-react";
import { useStore } from "../store";
import { ALL_BRANDS, MACHINES, MACHINE_NAMES, SETUP_NAMES, STYLE_NAMES } from "../data/machines";
import { variantText } from "../lib/mech";
import type { ExerciseDef, MachineVariant, SetupItem } from "../types";
import { Combo, DecBox, Sheet } from "./common";

const BW_SHARES = [0, 0.25, 0.33, 0.5, 0.65, 0.75, 0.9, 1];
const newId = () => `v${Math.random().toString(36).slice(2, 9)}`;

/** every gym named on any machine, newest typed first, for the gym field */
export function useGyms() {
  const library = useStore((s) => s.library);
  const gym = useStore((s) => s.settings.gym);
  return useMemo(() => [...new Set([...(gym ? [gym] : []), ...Object.values(library).flatMap((d) => (d.variants ?? []).map((v) => v.gym ?? "")).filter(Boolean)])].sort(), [library, gym]);
}

/** Rows of "seat height: 4". Edits stay local until you leave a field, so one setting is saved once, not on every key. */
export function SetupRows({ items, onCommit }: { items: SetupItem[]; onCommit: (items: SetupItem[]) => void }) {
  const [rows, setRows] = useState<SetupItem[]>(items);
  const done = (r: SetupItem[]) => onCommit(r.filter((x) => x.k.trim() || x.v.trim()).map((x) => ({ k: x.k.trim(), v: x.v.trim() })));
  const put = (i: number, p: Partial<SetupItem>) => setRows(rows.map((r, k) => (k === i ? { ...r, ...p } : r)));
  return (
    <div className="stack" style={{ gap: 8 }}>
      {rows.map((r, i) => (
        <div key={i} className="row" style={{ flexWrap: "nowrap", gap: 8 }} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) done(rows); }}>
          <Combo names={SETUP_NAMES} label={`Setting ${i + 1} name`} placeholder="Seat height" value={r.k} onPick={(v) => put(i, { k: v })} />
          <input className="input" style={{ width: 96, flex: "none" }} aria-label={`Setting ${i + 1} value`} placeholder="4" value={r.v} onChange={(e) => put(i, { v: e.target.value })} />
          <button className="btn ghost icon sm" aria-label={`Remove setting ${i + 1}`} onClick={() => { const n = rows.filter((_, k) => k !== i); setRows(n); done(n); }}><X size={16} /></button>
        </div>
      ))}
      <button className="btn sm" style={{ justifySelf: "start" }} onClick={() => setRows([...rows, { k: "", v: "" }])}><Plus size={16} /> Add a setting</button>
    </div>
  );
}

/** Make or change one machine variant of an exercise. */
export function VariantEditor({ exercise, variant, onClose, onSaved }: { exercise: string; variant: MachineVariant | null; onClose: () => void; onSaved?: (id: string) => void }) {
  const { library, setExercise, say } = useStore();
  const def = library[exercise] as ExerciseDef | undefined;
  const gyms = useGyms();
  const [f, setF] = useState({ machine: variant?.machine ?? "", brand: variant?.brand ?? "", gym: variant?.gym ?? useStore.getState().settings.gym ?? "", label: variant?.label ?? "", note: variant?.note ?? "" });
  const [own, setOwn] = useState(!!variant?.load);
  const [load, setLoad] = useState({ bwf: variant?.load?.bwf ?? def?.bwf ?? 0, base: variant?.load?.base ?? def?.base ?? null as number | null, dxVer: variant?.load?.ma?.dxVer ?? def?.ma?.dxVer ?? 0, dx: variant?.load?.ma?.dx ?? def?.ma?.dx ?? 0 });
  const [setup, setSetup] = useState<SetupItem[]>(variant?.setup ?? []);
  const brands = f.machine && MACHINES[f.machine]?.length ? MACHINES[f.machine] : ALL_BRANDS;
  const save = () => {
    if (!def) return;
    if (!f.machine.trim()) { say("Name the variation, for example Low bar"); return; }
    const v: MachineVariant = {
      id: variant?.id ?? newId(), machine: f.machine.trim(),
      ...(f.brand.trim() ? { brand: f.brand.trim() } : {}), ...(f.gym.trim() ? { gym: f.gym.trim() } : {}), ...(f.label.trim() ? { label: f.label.trim() } : {}), ...(f.note.trim() ? { note: f.note.trim() } : {}),
      ...(own ? { load: { bwf: load.bwf || undefined, base: load.base || undefined, ...(load.dxVer > 0 && load.dx > 0 ? { ma: { dxVer: load.dxVer, dx: load.dx, kind: "dist" as const } } : {}) } } : {}),
      ...(setup.length ? { setup } : {}),
    };
    const list = def.variants ?? [];
    setExercise(exercise, { variants: variant ? list.map((x) => (x.id === v.id ? v : x)) : [...list, v] });
    say(variant ? "Variation saved" : `${variantText(v)} added`); onSaved?.(v.id); onClose();
  };
  return (
    <Sheet title={variant ? "Edit variation" : `New variation for ${exercise}`} onClose={onClose}>
      <div className="stack">
        <label className="field"><span>Variation</span><Combo names={[...STYLE_NAMES, ...MACHINE_NAMES]} label="Variation" placeholder="Low bar, Smith machine, Wide grip" value={f.machine} onPick={(v) => setF({ ...f, machine: v })} max={12} /></label>
        <label className="field"><span>Brand (optional)</span><Combo names={brands} label="Brand" placeholder="Hammer Strength, Life Fitness" value={f.brand} onPick={(v) => setF({ ...f, brand: v })} max={12} /></label>
        <label className="field"><span>Gym (optional)</span><Combo names={gyms} label="Gym" placeholder="Main gym" value={f.gym} onPick={(v) => setF({ ...f, gym: v })} /></label>
        <label className="field"><span>Which one (optional)</span><input className="input" aria-label="Which one" placeholder="Left Smith, more friction" value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })} /></label>
        <label className="field"><span>Notes on this variation</span><textarea className="input" style={{ minHeight: 72, padding: 8 }} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="Bar feels heavier, stiff pin, shaky seat" /></label>
        <div className="stack" style={{ gap: 8 }}>
          <b>Settings to set up each time</b>
          <SetupRows items={setup} onCommit={setSetup} />
        </div>
        <label className="row" style={{ gap: 8 }}><input type="checkbox" checked={own} onChange={(e) => setOwn(e.target.checked)} /><span className="small">This variation counts load differently than {exercise}</span></label>
        {own && (
          <div className="stack" style={{ gap: 8 }}>
            <label className="field"><span>Bodyweight counts as</span>
              <select className="input" value={load.bwf} onChange={(e) => setLoad({ ...load, bwf: Number(e.target.value) })}>{BW_SHARES.map((v) => <option key={v} value={v}>{v === 0 ? "Nothing" : `${Math.round(v * 100)}% of bodyweight`}</option>)}</select></label>
            <label className="field"><span>Weight of the bar or carriage, in kg</span><DecBox value={load.base} empty min={0} max={500} label="Weight of the machine in kg" onCommit={(n) => setLoad({ ...load, base: n })} /></label>
            <div className="row wrap">
              <label className="field" style={{ flex: "1 1 130px" }}><span>Load rises (vertical)</span><DecBox value={load.dxVer || null} empty min={0.1} max={10000} label="Vertical distance the load moves" onCommit={(n) => setLoad({ ...load, dxVer: n ?? 0 })} /></label>
              <label className="field" style={{ flex: "1 1 130px" }}><span>Your limb travels</span><DecBox value={load.dx || null} empty min={0.1} max={10000} label="Distance your limb moves" onCommit={(n) => setLoad({ ...load, dx: n ?? 0 })} /></label>
            </div>
            <p className="faint xs">Smith calf raise: bodyweight counts, 100% of it, and the bar weight goes in the weight box. Leg press calf raise: bodyweight counts nothing, add the sled weight and the rise over travel. Leave the distances empty for a 1:1 machine. Switching machines in a session converts your weights to the same true resistance.</p>
          </div>
        )}
        <button className="btn primary" onClick={save}>Save variation</button>
      </div>
    </Sheet>
  );
}

/** Machines list for the exercise editor: add, edit, remove, and the setup used when no machine is chosen. */
export function VariantList({ exercise }: { exercise: string }) {
  const { library, setExercise } = useStore();
  const def = library[exercise];
  const [edit, setEdit] = useState<MachineVariant | "new" | null>(null);
  if (!def) return <p className="faint xs">Save the exercise first, then add machines to it.</p>;
  const list = def.variants ?? [];
  return (
    <div className="stack" style={{ gap: 8 }}>
      <div className="row between"><b>Variations</b><button className="btn sm" onClick={() => setEdit("new")}><Plus size={16} /> Add</button></div>
      <p className="faint xs">One exercise, done in different ways: high bar and low bar squat, or a calf raise on a Smith machine or a leg press. Add each way here. Every set stays under this exercise, tagged with the variation, and records and last-time weights compare like with like.</p>
      {list.length === 0 && <p className="dim small">No variations yet.</p>}
      {list.map((v) => (
        <div key={v.id} className="row between" style={{ gap: 8, padding: "6px 0", borderTop: "1px solid var(--line)" }}>
          <div style={{ minWidth: 0 }}><div className="small"><b>{variantText(v)}</b></div>{(v.setup?.length || v.note) ? <div className="faint xs">{[...(v.setup ?? []).map((x) => `${x.k} ${x.v}`), v.note].filter(Boolean).join(", ")}</div> : null}</div>
          <div className="row" style={{ flex: "none" }}>
            <button className="btn ghost icon sm" aria-label={`Edit ${variantText(v)}`} onClick={() => setEdit(v)}><Pencil size={16} /></button>
            <button className="btn ghost icon sm act-remove" aria-label={`Remove ${variantText(v)}`} onClick={() => confirm(`Remove ${variantText(v)} from ${exercise}? Logged history keeps its numbers.`) && setExercise(exercise, { variants: list.filter((x) => x.id !== v.id) })}><Trash2 size={16} /></button>
          </div>
        </div>
      ))}
      <div className="stack" style={{ gap: 8 }}>
        <b className="small">Settings when no machine is chosen</b>
        <SetupRows items={def.setup ?? []} onCommit={(s) => setExercise(exercise, { setup: s.length ? s : undefined })} />
      </div>
      {edit && <VariantEditor key={edit === "new" ? "new" : edit.id} exercise={exercise} variant={edit === "new" ? null : edit} onClose={() => setEdit(null)} />}
    </div>
  );
}

/** The sheet in a session: pick the machine you are on, with your gym first, and keep the settings you used. */
export function MachineSheet({ exercise, current, setup, onPick, onSetup, onClose }: { exercise: string; current?: string; setup: SetupItem[]; onPick: (id: string | undefined) => void; onSetup: (s: SetupItem[]) => void; onClose: () => void }) {
  const { library, settings, setSettings } = useStore();
  const def = library[exercise];
  const gyms = useGyms();
  const [adding, setAdding] = useState(false);
  const gym = settings.gym;
  const all = def?.variants ?? [];
  const sorted = [...all].sort((a, b) => Number(!!gym && b.gym === gym) - Number(!!gym && a.gym === gym));
  const cur = all.find((v) => v.id === current);
  return (
    <Sheet title={`Variation: ${exercise}`} onClose={onClose}>
      <div className="stack">
        <label className="field"><span>Gym you are in</span><Combo names={gyms} label="Gym you are in" placeholder="Main gym" value={gym ?? ""} onPick={(v) => setSettings({ gym: v.trim() ? v : undefined })} /></label>
        <div className="list">
          <button className="sess-row" aria-pressed={!current} onClick={() => { onPick(undefined); }}><div><div className="ex-name" style={{ fontSize: "1.1rem" }}>None chosen</div><div className="dim small">Uses the exercise's own load maths</div></div>{!current && <span className="pill ok">In use</span>}</button>
          {sorted.map((v) => (
            <button key={v.id} className="sess-row" aria-pressed={v.id === current} onClick={() => onPick(v.id)}>
              <div><div className="ex-name" style={{ fontSize: "1.1rem" }}>{variantText(v)}</div>
                <div className="dim small">{v.load ? `Counts load differently${v.load.bwf ? `, ${Math.round(v.load.bwf * 100)}% bodyweight` : ""}` : "Same load maths"}{v.note ? `. ${v.note}` : ""}</div></div>
              {v.id === current && <span className="pill ok">In use</span>}
            </button>
          ))}
        </div>
        <button className="btn" style={{ justifySelf: "start" }} onClick={() => setAdding(true)}><Plus size={16} /> Add a variation</button>
        <div className="stack" style={{ gap: 8 }}>
          <b>Settings used today{cur ? ` on ${variantText(cur)}` : ""}</b>
          <SetupRows key={current ?? "none"} items={setup} onCommit={onSetup} />
          <p className="faint xs">They are saved with this session and come back next time you pick this variation.</p>
        </div>
        <button className="btn primary" onClick={onClose}>Done</button>
      </div>
      {adding && <VariantEditor exercise={exercise} variant={null} onClose={() => setAdding(false)} onSaved={(id) => onPick(id)} />}
    </Sheet>
  );
}

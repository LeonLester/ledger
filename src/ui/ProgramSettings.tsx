import { Plus, Trash2 } from "lucide-react";
import { DEFAULT_RIR_TYPES } from "../lib/rir";
import { useStore } from "../store";
import { DecBox, Fold, IntBox, MODE_NAMES, ModeMenu } from "./common";

function RirTypes() {
  const { settings, setSettings } = useStore();
  const rpe = settings.effort === "rpe";
  const types = settings.rirTypes ?? DEFAULT_RIR_TYPES;
  const put = (t: typeof types) => setSettings({ rirTypes: t });
  const upd = (i: number, p: Partial<(typeof types)[number]>) => put(types.map((t, k) => (k === i ? { ...t, ...p } : t)));
  return (
    <section className="stack" aria-label="RIR types">
      <div><p className="dim small">Give each kind of exercise its own effort target across a block. In Plan you choose a type per exercise and per training day, and its {rpe ? "RPE" : "RIR"} moves from the first week to the last build week. A deload week sits above the start.</p></div>
      <div className="stack" style={{ gap: 8 }}>
        <div className="row xs faint" style={{ flexWrap: "nowrap", gap: 8 }}><span style={{ flex: 1 }}>Name</span><span style={{ width: 64, textAlign: "center" }}>First week</span><span style={{ width: 64, textAlign: "center" }}>Last week</span><span style={{ width: 36 }} /></div>
        {types.map((t, i) => (
          <div key={t.id} className="row" style={{ flexWrap: "nowrap", gap: 8 }}>
            <input className="input" aria-label={`Name of type ${i + 1}`} value={t.name} onChange={(e) => upd(i, { name: e.target.value })} />
            <IntBox label={`${t.name} first week ${rpe ? "RPE" : "RIR"}`} style={{ width: 64, flex: "none", textAlign: "center" }} min={0} max={rpe ? 10 : 20} value={rpe ? 10 - t.start : t.start} onCommit={(n) => n != null && upd(i, { start: rpe ? 10 - n : n })} />
            <IntBox label={`${t.name} last week ${rpe ? "RPE" : "RIR"}`} style={{ width: 64, flex: "none", textAlign: "center" }} min={0} max={rpe ? 10 : 20} value={rpe ? 10 - t.end : t.end} onCommit={(n) => n != null && upd(i, { end: rpe ? 10 - n : n })} />
            <button className="btn ghost icon sm act-remove" aria-label={`Remove ${t.name}`} onClick={() => put(types.filter((_, k) => k !== i))}><Trash2 size={16} /></button>
          </div>
        ))}
      </div>
      <div className="row wrap"><button className="btn sm" onClick={() => put([...types, { id: `t${Date.now().toString(36)}`, name: `Type ${types.length + 1}`, start: 4, end: 1 }])}><Plus size={16} /> Add type</button>
        <button className="btn ghost sm" onClick={() => put(DEFAULT_RIR_TYPES)}>Reset to defaults</button></div>
      <p className="faint xs">Existing plans keep their numbers. A type applies when you build a program or edit sessions and pick it for an exercise.</p>
    </section>
  );
}

function MyoSettings() {
  const { settings, setSettings } = useStore();
  return (
    <section className="stack" aria-label="Myo-reps">
      <div><p className="dim small">Tap a set number while logging to make it a myo-rep set: do your reps, rest a few seconds, add a mini-set, and repeat. These settings decide how such a set counts toward weekly volume and how long the rests are.</p></div>
      <div className="row" style={{ alignItems: "end" }}>
        <label className="field" style={{ flex: 1 }}><span>A myo set counts as (sets)</span><DecBox label="A myo set counts as (sets)" min={0} max={5} value={settings.myoSet ?? 1} onCommit={(n) => n != null && setSettings({ myoSet: n })} /></label>
        <label className="field" style={{ flex: 1 }}><span>Each mini-set adds (sets)</span><DecBox label="Each mini-set adds (sets)" min={0} max={2} value={settings.myoMini ?? 0} onCommit={(n) => n != null && setSettings({ myoMini: n })} /></label>
      </div>
      <label className="field"><span>Rest between mini-sets (seconds)</span><IntBox label="Rest between mini-sets (seconds)" min={5} max={120} value={settings.myoRest ?? 15} onCommit={(n) => n != null && setSettings({ myoRest: n })} /></label>
      <p className="faint xs">Example: 1 and 0 counts every myo set as one set. 0.5 and 0 counts it as half a set. 1 and 0.25 counts an activation set plus 4 mini-sets as 2 sets. This only changes the Volume view in Progress.</p>
    </section>
  );
}


/** Settings that belong to the program you are running: how loads progress, when it started, effort targets and myo-reps. */
export function ProgramSettings() {
  const { settings, setSettings } = useStore();
  return (
    <div className="stack">
      <div className="row between"><div><b>Progression mode</b><div className="dim small">{MODE_NAMES[settings.mode] ?? settings.mode}</div></div><ModeMenu value={settings.mode} onChange={(mode) => setSettings({ mode })} /></div>
      <label className="field"><span>Start date, used to date old sessions</span><input type="date" className="input" value={settings.mesoStart ?? ""} onChange={(e) => setSettings({ mesoStart: e.target.value || null })} /></label>
      <Fold title="RIR types" hint="Effort targets across a block"><RirTypes /></Fold>
      <Fold title="Myo-reps" hint="How a myo set counts toward volume"><MyoSettings /></Fold>
    </div>
  );
}

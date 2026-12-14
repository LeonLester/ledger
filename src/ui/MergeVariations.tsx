import { useMemo, useState } from "react";
import { useStore } from "../store";
import { mergeVariants, suggestMerges, type MergePart } from "../lib/variants";
import { Sheet } from "./common";

type Pick = { base: string; parts: (MergePart & { on: boolean })[] };

/** the front words of a name once the base is taken off its end: "Low bar squat" for base "Squat" is "Low bar" */
const nameFor = (from: string, base: string) => {
  const b = base.trim().toLowerCase(), f = from.trim();
  if (b && f.toLowerCase() === b) return "Standard";
  if (b && f.toLowerCase().endsWith(" " + b)) { const t = f.slice(0, f.length - b.length).trim(); return t[0].toUpperCase() + t.slice(1); }
  return f;
};

/**
 * Library tool: fold exercises like "High bar squat" and "Low bar squat" into one "Squat" with variations.
 * Logged sets are kept and tagged; a preview says what changes and Undo puts everything back.
 */
export function MergeVariations({ onClose }: { onClose: () => void }) {
  const { library, mesos, sessions, mergeVariations } = useStore();
  const suggestions = useMemo(() => suggestMerges(library), [library]);
  const [pick, setPick] = useState<Pick | null>(null);
  const [q, setQ] = useState("");
  const [done, setDone] = useState<{ base: string; counts: { exercises: number; logs: number; sets: number; plans: number }; undo: () => Promise<void> } | null>(null);
  const [undone, setUndone] = useState(false);
  const on = pick?.parts.filter((p) => p.on) ?? [];
  const preview = useMemo(() => (pick && on.length >= 2 && pick.base.trim() ? mergeVariants(library, mesos, sessions, pick.base.trim(), on).counts : null), [pick, library, mesos, sessions]); // eslint-disable-line react-hooks/exhaustive-deps
  const names = useMemo(() => Object.keys(library).sort(), [library]);
  const start = (base: string, parts: MergePart[]) => setPick({ base, parts: parts.map((p) => ({ ...p, on: true })) });
  const custom = () => setPick({ base: "", parts: [] });
  const toggle = (from: string) => setPick((p) => {
    if (!p) return p;
    const has = p.parts.find((x) => x.from === from);
    return { ...p, parts: has ? p.parts.map((x) => (x.from === from ? { ...x, on: !x.on } : x)) : [...p.parts, { from, name: nameFor(from, p.base), on: true }] };
  });
  const run = () => {
    if (!pick || !preview) return;
    const r = mergeVariations(pick.base.trim(), on.map(({ from, name }) => ({ from, name })));
    setDone({ base: pick.base.trim(), counts: r.counts, undo: r.undo }); setPick(null); setUndone(false);
  };

  if (done) return (
    <Sheet title={undone ? "Merge undone" : "Merged"} onClose={onClose}>
      {undone ? <p className="dim small">Everything is back as it was.</p> : (
        <p className="small"><b>{done.base}</b> now has {done.counts.exercises} variations. {done.counts.sets} logged sets in {done.counts.logs} sessions kept and tagged{done.counts.plans ? `, ${done.counts.plans} plan rows now name the variation` : ""}.</p>
      )}
      {!undone && <button className="btn" onClick={async () => { await done.undo(); setUndone(true); }}>Undo</button>}
      <button className="btn primary" onClick={onClose}>Done</button>
    </Sheet>
  );

  if (pick) {
    const shown = names.filter((n) => !q || n.toLowerCase().includes(q.toLowerCase()));
    return (
      <Sheet title="Merge into variations" onClose={() => setPick(null)}>
        <label className="field"><span>One exercise called</span><input className="input" aria-label="Name of the merged exercise" value={pick.base} onChange={(e) => setPick({ ...pick, base: e.target.value })} placeholder="Squat" /></label>
        <div className="stack" style={{ gap: 6 }}>
          {pick.parts.map((p) => {
            const n = sessions.reduce((a, s) => a + s.exercises.filter((e) => e.exercise === p.from).reduce((b, e) => b + e.sets.length, 0), 0);
            return (
              <div key={p.from} className="row" style={{ gap: 8, flexWrap: "nowrap" }}>
                <input type="checkbox" aria-label={`Include ${p.from}`} checked={p.on} onChange={() => toggle(p.from)} />
                <div style={{ flex: 1, minWidth: 0 }}><div className="small">{p.from}</div><div className="faint xs">{n} logged sets</div></div>
                <input className="input" style={{ width: 130, flex: "none" }} aria-label={`Variation name for ${p.from}`} value={p.name} onChange={(e) => setPick({ ...pick, parts: pick.parts.map((x) => (x.from === p.from ? { ...x, name: e.target.value } : x)) })} />
              </div>
            );
          })}
        </div>
        <details>
          <summary className="small">Add more exercises</summary>
          <input className="input" aria-label="Find an exercise to add" placeholder="Find an exercise" value={q} onChange={(e) => setQ(e.target.value)} style={{ margin: "6px 0" }} />
          <div className="stack" style={{ gap: 2, maxHeight: 180, overflow: "auto" }}>
            {shown.filter((n) => !pick.parts.some((p) => p.from === n)).slice(0, 30).map((n) => <button key={n} className="btn sm ghost" style={{ justifyContent: "flex-start" }} onClick={() => toggle(n)}>{n}</button>)}
          </div>
        </details>
        <p className="faint xs">{preview ? `${preview.sets} logged sets in ${preview.logs} sessions are kept and tagged with their variation. ${preview.plans} plan rows change. The old entries leave the library.` : "Pick at least two exercises and name the merged one."}</p>
        <button className="btn primary" disabled={!preview} onClick={run}>Merge</button>
      </Sheet>
    );
  }

  return (
    <Sheet title="Merge into variations" onClose={onClose}>
      <p className="dim small">Turn separate entries such as High bar squat and Low bar squat into one Squat with variations. Nothing is lost: every set stays, tagged with its variation, and you can undo right after.</p>
      {suggestions.length === 0 && <p className="dim small">No obvious groups found. Pick the exercises yourself.</p>}
      <div className="list">
        {suggestions.slice(0, 8).map((g) => (
          <button key={g.base} className="sess-row" onClick={() => start(g.base, g.parts)}>
            <div><div className="ex-name" style={{ fontSize: "1.05rem" }}>{g.base}</div><div className="dim small">{g.parts.map((p) => p.from).join(", ")}</div></div>
          </button>
        ))}
      </div>
      <button className="btn" onClick={custom}>Pick exercises myself</button>
    </Sheet>
  );
}

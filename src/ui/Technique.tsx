import { useEffect, useRef, useState } from "react";
import { Video } from "lucide-react";
import { useStore } from "../store";
import { analyze, PLATE_M, Tracker, type Analysis, type Pt } from "../lib/barpath";
import type { BarPathRec } from "../types";
import { Seg, Sheet } from "./common";
import { useClip } from "./clip";
import { SURE, usePlate } from "./plate";
import { PointPicker, type Line, type Mark } from "./PointPicker";

const TAGS = ["Depth", "Bar drift", "Hips rise", "Lockout", "Pause", "Grip", "Brace", "Setup"];
const FPS = 30;

/** Small plot of a stored path. x is centimetres right, y centimetres up. */
export function PathPlot({ pts, w = 120, h = 170 }: { pts: [number, number][]; w?: number; h?: number }) {
  if (pts.length < 2) return null;
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const span = Math.max(Math.max(...ys) - Math.min(...ys), (Math.max(...xs) - Math.min(...xs)) * 1.5, 10);
  const sc = (h - 16) / span, cx = (Math.max(...xs) + Math.min(...xs)) / 2, cy = (Math.max(...ys) + Math.min(...ys)) / 2;
  const P = (p: [number, number]) => `${(w / 2 + (p[0] - cx) * sc).toFixed(1)},${(h / 2 - (p[1] - cy) * sc).toFixed(1)}`;
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label="Bar path">
      <line x1={w / 2 + (pts[0][0] - cx) * sc} x2={w / 2 + (pts[0][0] - cx) * sc} y1={4} y2={h - 4} stroke="var(--line)" strokeDasharray="3 4" />
      <polyline points={pts.map(P).join(" ")} fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={P(pts[pts.length - 1]).split(",")[0]} cy={P(pts[pts.length - 1]).split(",")[1]} r="4" fill="var(--accent)" />
    </svg>
  );
}

function BarPathTool({ id, i, nSets, onSaved }: { id: string; i: number; nSets: number; onSaved: () => void }) {
  const { updateEx, say } = useStore();
  const clip = useClip();
  const { vid, src, dim, range, setRange, version } = clip;
  const plate = usePlate(Math.max(10, dim.h * 0.1));
  const [busy, setBusy] = useState<number | null>(null);
  const [res, setRes] = useState<{ a: Analysis; track: Pt[] } | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [setNo, setSetNo] = useState(0);
  const [msg, setMsg] = useState("");

  /** show a frame and look for the plate on it */
  const frameAt = async (t: number, force = false) => {
    await clip.showFrame(t);
    const cs = plate.find(clip.grab(), force);
    setMsg(cs[0] && cs[0].score >= SURE ? "" : "No plate found on this frame. Tap the plate centre, then drag the round handle to its outer rim.");
  };
  const onFile = (f: File | undefined) => { if (!f) return; setRes(null); setLines([]); plate.clear(); setMsg(""); clip.onFile(f); };
  useEffect(() => { if (dim.w && src) void frameAt(range[0], true); /* eslint-disable-next-line */ }, [dim.w, src]);

  const run = async () => {
    const c = plate.circle; if (!c) return;
    setMsg(""); setRes(null); setLines([]);
    const t0 = range[0], t1 = range[1], n = Math.floor((t1 - t0) * FPS);
    if (n < 10) { setMsg("Pick at least a third of a second."); return; }
    await clip.showFrame(t0);
    const tr = new Tracker(clip.grab(), c.x, c.y, c.r);
    const track: Pt[] = [{ t: 0, x: c.x, y: c.y }]; let lost = 0;
    for (let k = 1; k <= n; k++) {
      await clip.seek(t0 + k / FPS);
      const s = tr.step(clip.grab()); track.push({ t: k / FPS, x: s.x, y: s.y });
      lost = s.quality < 0.4 ? lost + 1 : 0;
      if (lost > 10) { track.splice(track.length - 10); setMsg("Lost the plate partway. The path up to that point is kept."); break; }
      if (k % 6 === 0) { setBusy(Math.round((k / n) * 100)); await new Promise((ok) => setTimeout(ok)); }
    }
    setBusy(null);
    const a = analyze(track, PLATE_M / 2 / c.r);
    await clip.showFrame(t0);
    const vmax = Math.max(0.3, ...a.series.map((s) => Math.abs(s.v)));
    setLines(track.slice(1).map((p, k) => {
      const q = Math.min(1, Math.abs(a.series[k + 1]?.v ?? 0) / vmax);
      return { pts: [[track[k].x, track[k].y], [p.x, p.y]], color: q > 0.66 ? "#35b36b" : q > 0.33 ? "#f2c230" : "#e5483c", width: 3 };
    }));
    setRes({ a, track });
    if (a.reps.length === 0) setMsg("No full reps found. Check the plate stayed marked and the clip covers the whole set.");
  };

  const save = () => {
    if (!res) return;
    const rec: BarPathRec = { set: setNo, at: Date.now(), fps: FPS, pts: res.a.pts, reps: res.a.reps };
    updateEx(id, i, (e) => ({ ...e, paths: [...(e.paths ?? []).filter((p) => p.set !== setNo), rec] }));
    say("Bar path saved"); onSaved();
  };

  const c = plate.circle;
  const marks: Mark[] = [{ id: "plate", kind: "circle", x: c?.x ?? 0, y: c?.y ?? 0, r: c?.r, color: "#2f6bff", label: "45 cm plate", empty: !c }];
  const status = busy != null ? `Tracking ${busy}%` : res ? "Done. Pinch to zoom into the path." : c ? (plate.cands.length > 1 && !plate.cands.some((q) => Math.hypot(q.x - c.x, q.y - c.y) > c.r * 0.5) ? "Plate found. Check the ring sits on the outer rim, or tap another circled plate." : "Check the ring sits on the outer rim. Drag the centre dot to move it, the edge dot to resize, or pinch to zoom in first.") : "Tap the centre of the plate.";

  return (
    <div className="stack">
      <p className="dim small">Film from the side with the whole plate in view and the camera still. The app finds the plate for you. The 45 cm plate sets the scale.</p>
      <div className="row wrap">
        <label className="btn"><Video size={18} /> Choose video<input type="file" accept="video/*" hidden onChange={(e) => onFile(e.target.files?.[0])} /></label>
        <label className="btn ghost"><Video size={18} /> Record video<input type="file" accept="video/*" capture="environment" hidden onChange={(e) => onFile(e.target.files?.[0])} /></label>
      </div>
      {src && <video ref={vid} src={src} muted playsInline preload="auto" onLoadedMetadata={clip.onMeta} style={{ display: "none" }} />}
      {src && dim.w > 0 && (
        <>
          <PointPicker source={vid.current} version={version} w={dim.w} h={dim.h} marks={res ? [] : marks} lines={lines} active={res || busy != null ? null : "plate"} onChange={(_, v) => plate.change(v)}
            candidates={res ? [] : plate.cands} onCandidate={plate.choose} label="Video frame. Place the ring on the plate rim." />
          <p className="small" role="status">{status}</p>
          <div className="row wrap">
            <label className="field" style={{ flex: "1 1 140px" }}><span>Start {range[0].toFixed(1)} s</span><input type="range" min={0} max={dim.dur} step={0.1} value={range[0]} disabled={busy != null} onChange={(e) => { const v = Math.min(Number(e.target.value), range[1] - 0.5); setRange([v, range[1]]); setRes(null); setLines([]); void frameAt(v); }} /></label>
            <label className="field" style={{ flex: "1 1 140px" }}><span>End {range[1].toFixed(1)} s</span><input type="range" min={0} max={dim.dur} step={0.1} value={range[1]} disabled={busy != null} onChange={(e) => setRange([range[0], Math.max(Number(e.target.value), range[0] + 0.5)])} /></label>
          </div>
          <div className="row wrap">
            <button className="btn primary" disabled={!c || busy != null || !!res} onClick={run}>Track bar path</button>
            <button className="btn" disabled={busy != null} onClick={() => { setRes(null); setLines([]); void frameAt(range[0], true); }}>Find plate again</button>
            {plate.cands.length > 1 && !res && <button className="btn ghost" disabled={busy != null} onClick={plate.next}>Next plate</button>}
          </div>
        </>
      )}
      {msg && <p className="small" role="status">{msg}</p>}
      {res && res.a.reps.length > 0 && (
        <div className="stack">
          <table className="t"><thead><tr><th>Rep</th><th>ROM</th><th>Avg up</th><th>Peak</th><th>Drift</th></tr></thead><tbody>
            {res.a.reps.map((m, k) => <tr key={k}><td>{k + 1}</td><td className="num">{(m.rom * 100).toFixed(0)} cm</td><td className="num">{m.mcv.toFixed(2)} m/s</td><td className="num">{m.pv.toFixed(2)} m/s</td><td className="num">{m.dev.toFixed(1)} cm</td></tr>)}
          </tbody></table>
          <p className="small">{res.a.velLoss != null ? `Velocity loss first to last rep: ${res.a.velLoss}%. ` : ""}Mean horizontal drift {res.a.meanDev} cm. Line colour: green fast, yellow medium, red slow.</p>
          <div className="field"><span>Save to set</span><Seg value={setNo} onChange={setSetNo} options={Array.from({ length: nSets }, (_, k) => ({ v: k, label: String(k + 1) }))} label="Set" /></div>
          <button className="btn primary" onClick={save}>Save bar path</button>
        </div>
      )}
    </div>
  );
}

export function TechSheet({ id, i, onClose }: { id: string; i: number; onClose: () => void }) {
  const { sessions, updateEx } = useStore();
  const e = sessions.find((s) => s.id === id)!.exercises[i];
  const [tab, setTab] = useState<"form" | "path">("form");
  return (
    <Sheet title={`Technique: ${e.exercise}`} onClose={onClose}>
      <Seg full value={tab} onChange={setTab} options={[{ v: "form", label: "Form" }, { v: "path", label: "Bar path" }]} label="Section" />
      {tab === "form" ? (
        <div className="stack">
          <div className="field"><span>Rate your technique this session</span>
            <Seg full value={e.tech ?? 0} onChange={(v) => updateEx(id, i, (x) => ({ ...x, tech: v }))} options={[1, 2, 3, 4, 5].map((v) => ({ v, label: String(v) }))} label="Technique rating" /></div>
          <div className="field"><span>What to work on</span>
            <div className="row wrap" style={{ gap: 8 }}>{TAGS.map((t) => { const on = e.form?.includes(t); return <button key={t} className={`pill ${on ? "acc" : ""}`} aria-pressed={!!on} style={{ minHeight: 36, fontSize: ".85rem" }} onClick={() => updateEx(id, i, (x) => ({ ...x, form: on ? x.form!.filter((q) => q !== t) : [...(x.form ?? []), t] }))}>{t}</button>; })}</div></div>
          {(e.paths ?? []).length > 0 && <div className="field"><span>Saved bar paths</span><div className="row wrap" style={{ gap: 16 }}>{e.paths!.map((p) => <div key={p.set}><PathPlot pts={p.pts} w={110} h={150} /><div className="small">Set {p.set + 1}, {p.reps.length} reps</div></div>)}</div></div>}
        </div>
      ) : <BarPathTool id={id} i={i} nSets={e.sets.length} onSaved={() => setTab("form")} />}
    </Sheet>
  );
}

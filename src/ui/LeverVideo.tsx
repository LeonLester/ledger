import { useEffect, useRef, useState } from "react";
import { Download, Video } from "lucide-react";
import { useStore } from "../store";
import { PLATE_M, toGray, Tracker, type Pt } from "../lib/barpath";
import { BINS, jointProfile, leverCsv, leverProfile, torqueNm, type JointFrame, type LeverResult } from "../lib/leverpath";
import { JOINTS, LM, bestSide, jointAngle, type JointId } from "../lib/joints";
import { loadPose } from "../lib/pose";
import type { JointCurve, MechSpec } from "../types";
import { DecBox, LineChart, Seg } from "./common";

const FPS = 30;
type Step = "ref" | "refEdge" | "load" | "force" | "ready";
const PROMPT: Record<Step, string> = {
  ref: "Tap the centre of the reference plate. It can be any plate in the frame, loaded or not.",
  refEdge: "Tap the outer edge of that plate. A 45 cm plate sets the scale.",
  load: "Tap the point on the load that carries the weight, for example the centre of the loaded plate.",
  force: "Tap the point where you push or pull, for example the middle of your shoe or the handle.",
  ready: "Ready. Trim the clip to the set, then track.",
};
const f1 = (n: number) => (Math.round(n * 10) / 10).toString();
const f2 = (n: number) => (Math.round(n * 100) / 100).toString();
const jointName = (id: string) => JOINTS.find((j) => j.id === id)?.label ?? id;

/** The saved or fresh curves of a machine: resistance along the stroke, and what it does to each joint. Pass the plate load to see kg and N·m. */
export function LeverCurves({ ma, plates }: { ma: MechSpec; plates: number | null }) {
  const [id, setId] = useState(ma.joints?.[0]?.id ?? "");
  if (!ma.prof) return null;
  const pct = (q: number) => `${Math.round((q + 0.5) * (100 / BINS))}%`;
  const j: JointCurve | undefined = ma.joints?.find((x) => x.id === id) ?? ma.joints?.[0];
  return (
    <div className="stack" style={{ gap: 8 }}>
      <b className="small">Resistance along the stroke</b>
      <LineChart points={ma.prof.map((v, q) => ({ x: q, y: plates ? v * plates : v, label: pct(q) }))} unit={plates ? "kg" : "kg per kg"} height={150} />
      {ma.joints && ma.joints.length > 0 && j && (
        <>
          <b className="small">Joint leverage</b>
          <Seg full value={j.id} onChange={setId} options={ma.joints.map((x) => ({ v: x.id, label: jointName(x.id) }))} label="Joint" />
          <p className="small">{jointName(j.id)} goes from {f1(j.ang[0])}° to {f1(j.ang[BINS - 1])}°. The load's lever arm on it goes from {f1(j.arm[0])} cm to {f1(j.arm[BINS - 1])} cm, longest {f1(Math.max(...j.arm))} cm at {pct(j.arm.indexOf(Math.max(...j.arm)))} of the stroke.</p>
          {plates ? <LineChart points={j.arm.map((a, q) => ({ x: q, y: torqueNm(ma.prof![q] * plates, a), label: pct(q) }))} unit="N·m" height={150} /> : <LineChart points={j.arm.map((a, q) => ({ x: q, y: a, label: pct(q) }))} unit="cm" height={150} />}
          <p className="faint xs">{plates ? "Torque the muscles around this joint must beat, from the plates and the lever arm. Bodyweight of the limbs is not counted." : "Enter the plate load for torque."}</p>
        </>
      )}
      {ma.at && <p className="faint xs">Measured {new Date(ma.at).toLocaleDateString()}.</p>}
    </div>
  );
}

/**
 * Measures how hard a machine really is, from one side-on video. The load is tracked for its vertical rise and the
 * force point for the distance it travels. The ratio is the mechanical advantage, and it is read at ten places along the stroke.
 */
export function LeverVideoTool({ exercise, onApply }: { exercise?: string; onApply?: (ma: MechSpec) => void }) {
  const { setExercise, say } = useStore();
  const vid = useRef<HTMLVideoElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [dim, setDim] = useState({ w: 0, h: 0, dur: 0 });
  const [range, setRange] = useState<[number, number]>([0, 0]);
  const [step, setStep] = useState<Step>("ref");
  const [ref, setRef] = useState<[number, number] | null>(null);
  const [rad, setRad] = useState(0);
  const [load, setLoad] = useState<[number, number] | null>(null);
  const [force, setForce] = useState<[number, number] | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [res, setRes] = useState<LeverResult | null>(null);
  const [plates, setPlates] = useState<number | null>(100);
  const [joints, setJoints] = useState(true);
  const [saveTo, setSaveTo] = useState(exercise ?? "");
  const [meas, setMeas] = useState<MechSpec | null>(null);
  const library = useStore((st) => st.library);
  const [msg, setMsg] = useState("");

  useEffect(() => () => { if (src) URL.revokeObjectURL(src); }, [src]);
  const seek = (t: number) => new Promise<void>((ok) => { const v = vid.current!; const h = () => { v.removeEventListener("seeked", h); ok(); }; v.addEventListener("seeked", h); v.currentTime = Math.min(Math.max(0, t), v.duration || t); });
  const draw = () => { const g = cv.current!.getContext("2d", { willReadFrequently: true })!; g.drawImage(vid.current!, 0, 0, dim.w, dim.h); return g; };
  const ring = (g: CanvasRenderingContext2D, p: [number, number] | null, r: number, color: string) => {
    if (!p) return;
    g.strokeStyle = color; g.lineWidth = 2; g.beginPath(); g.arc(p[0], p[1], Math.max(r, 5), 0, 7); g.stroke();
    g.beginPath(); g.moveTo(p[0] - 7, p[1]); g.lineTo(p[0] + 7, p[1]); g.moveTo(p[0], p[1] - 7); g.lineTo(p[0], p[1] + 7); g.stroke();
  };
  const paint = (m: { ref?: [number, number] | null; rad?: number; load?: [number, number] | null; force?: [number, number] | null }) => {
    const g = draw();
    ring(g, m.ref ?? null, m.rad ?? 0, "#2f6bff"); ring(g, m.load ?? null, 12, "#35b36b"); ring(g, m.force ?? null, 12, "#f2a230");
    return g;
  };
  const showFrame = async (t: number) => { await seek(t); draw(); };
  const clear = () => { setRef(null); setRad(0); setLoad(null); setForce(null); setStep("ref"); setRes(null); setMsg(""); };

  const onFile = (file: File | undefined) => { if (!file) return; clear(); setSrc(URL.createObjectURL(file)); };
  const onMeta = () => {
    const v = vid.current!; const W = Math.min(480, v.videoWidth || 480); const H = Math.round(((v.videoHeight || 270) * W) / (v.videoWidth || 480));
    setDim({ w: W, h: H, dur: v.duration }); setRange([0, Math.min(v.duration, 40)]);
  };
  useEffect(() => { if (dim.w && src) void showFrame(range[0]); /* eslint-disable-next-line */ }, [dim.w, src]);

  const tap = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (busy != null || res || step === "ready") return;
    const b = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - b.left) * dim.w) / b.width, y = ((e.clientY - b.top) * dim.h) / b.height;
    const p: [number, number] = [x, y];
    if (step === "ref") { setRef(p); setStep("refEdge"); paint({ ref: p }); }
    else if (step === "refEdge" && ref) { const r = Math.max(6, Math.hypot(x - ref[0], y - ref[1])); setRad(r); setStep("load"); paint({ ref, rad: r }); }
    else if (step === "load") { setLoad(p); setStep("force"); paint({ ref, rad, load: p }); }
    else if (step === "force") { setForce(p); setStep("ready"); paint({ ref, rad, load, force: p }); }
  };
  const loadIsRef = () => { if (!ref) return; setLoad(ref); setStep("force"); paint({ ref, rad, load: ref }); };

  const run = async () => {
    if (!ref || !load || !force) return;
    setMsg(""); setRes(null);
    const t0 = range[0], n = Math.floor((range[1] - t0) * FPS);
    if (n < 10) { setMsg("Pick at least a third of a second."); return; }
    await showFrame(t0);
    let g = draw(); let fr = toGray(g.getImageData(0, 0, dim.w, dim.h).data, dim.w, dim.h);
    const tl = new Tracker(fr, load[0], load[1], load === ref ? rad : Math.max(14, rad * 0.6));
    const tf = new Tracker(fr, force[0], force[1], Math.max(14, rad * 0.6));
    let pose: Awaited<ReturnType<typeof loadPose>> | null = null;
    if (joints) { try { setMsg("Loading body tracking"); pose = await loadPose(); setMsg(""); } catch { setMsg("Body tracking did not start, so joints are skipped."); } }
    const raw: ({ lm: { x: number; y: number }[]; ang: Partial<Record<JointId, number>> } | null)[] = [];
    let side: "L" | "R" | null = null;
    const readPose = (k: number) => {
      const r = pose ? pose.detect(vid.current!, k * 40 + 1) : null;
      if (!r) { raw.push(null); return; }
      side ??= bestSide(r.lm);
      const ang: Partial<Record<JointId, number>> = {};
      for (const j of JOINTS) { const a = jointAngle(r.world, j.id, side); if (a != null && (r.lm[LM[j.b] + (side === "R" ? 1 : 0)]?.v ?? 1) > 0.4) ang[j.id] = a; }
      raw.push({ lm: r.lm, ang });
    };
    readPose(0);
    const L: Pt[] = [{ t: 0, x: load[0], y: load[1] }], F: Pt[] = [{ t: 0, x: force[0], y: force[1] }];
    let lost = 0;
    for (let k = 1; k <= n; k++) {
      await seek(t0 + k / FPS); g = draw(); fr = toGray(g.getImageData(0, 0, dim.w, dim.h).data, dim.w, dim.h);
      const a = tl.step(fr), b = tf.step(fr);
      L.push({ t: k / FPS, x: a.x, y: a.y }); F.push({ t: k / FPS, x: b.x, y: b.y });
      readPose(k);
      lost = a.quality < 0.4 || b.quality < 0.4 ? lost + 1 : 0;
      if (lost > 10) { L.splice(L.length - 10); F.splice(F.length - 10); setMsg("Lost a point partway. The part up to there is used."); break; }
      if (k % 6 === 0) { setBusy(Math.round((k / n) * 100)); await new Promise((ok) => setTimeout(ok)); }
    }
    setBusy(null);
    pose?.close();
    const cm = (PLATE_M * 100) / 2 / rad;
    const out = leverProfile(L, F, cm);
    let jc: JointCurve[] = [];
    if (out && side) {
      const frames: (JointFrame | null)[] = F.map((_, i) => {
        const r = raw[i]; if (!r) return null;
        const pos: JointFrame["pos"] = {};
        for (const j of JOINTS) { const p = r.lm[LM[j.b] + (side === "R" ? 1 : 0)]; if (p) pos[j.id] = [(p.x * dim.w - F[0].x) * cm, -(p.y * dim.h - F[0].y) * cm]; }
        return { ang: r.ang, pos };
      });
      jc = jointProfile(out, frames, JOINTS.map((j) => j.id));
    }
    setMeas(out ? { dxVer: +out.rise.toFixed(1), dx: +out.travel.toFixed(1), kind: "dist", prof: out.prof.map((v) => +v.toFixed(3)), joints: jc.length ? jc : undefined, at: Date.now() } : null);
    await showFrame(t0);
    const g2 = draw(); g2.lineWidth = 3; g2.lineCap = "round";
    for (const [track, color] of [[L, "#35b36b"], [F, "#f2a230"]] as const) {
      g2.strokeStyle = color; g2.beginPath(); track.forEach((p, k) => (k ? g2.lineTo(p.x, p.y) : g2.moveTo(p.x, p.y))); g2.stroke();
    }
    setRes(out);
    if (!out) setMsg("No full push found. Check both points stayed on target and the clip covers whole reps.");
  };

  const csv = async () => {
    if (!res) return;
    const file = new File([leverCsv(res, plates, meas?.joints)], "lever-curve.csv", { type: "text/csv" });
    if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: "Lever curve" }); return; } catch { /* cancelled, fall through to a download */ } }
    const a = document.createElement("a"); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };
  const apply = () => {
    if (!res) return;
    if (!meas) return;
    if (onApply) onApply(meas);
    else if (saveTo) { setExercise(saveTo, { ma: meas, lever: undefined }); say(`Curve saved for ${saveTo}. Sets now show the true resistance.`); }
  };

  const verdict = !res ? "" : res.verdict === "even" ? "The load feels about as heavy as the plates weigh." : res.verdict === "disadvantage" ? `Mechanical disadvantage: you feel ${f2(res.ratio)} kg for each 1 kg of plates.` : `Mechanical advantage: you feel ${f2(res.ratio)} kg for each 1 kg of plates.`;

  return (
    <div className="stack">
      <p className="dim small">Film from the side with the camera still, the reference plate, the load and your foot or hand all in view. Tap the plate centre and edge, the load, then the point you push or pull. The load only counts for how high it rises. The point you push counts for the whole distance it travels.</p>
      <label className="row" style={{ gap: 8 }}><input type="checkbox" checked={joints} onChange={(e) => setJoints(e.target.checked)} /><span className="small">Also read joint angles and how the load levers each joint (slower)</span></label>
      <div className="row wrap">
        <label className="btn"><Video size={18} /> Choose video<input type="file" accept="video/*" hidden onChange={(e) => onFile(e.target.files?.[0])} /></label>
        <label className="btn ghost"><Video size={18} /> Record video<input type="file" accept="video/*" capture="environment" hidden onChange={(e) => onFile(e.target.files?.[0])} /></label>
      </div>
      {src && <video ref={vid} src={src} muted playsInline preload="auto" onLoadedMetadata={onMeta} style={{ display: "none" }} />}
      {src && dim.w > 0 && (
        <>
          <div className="canvas-wrap"><canvas ref={cv} width={dim.w} height={dim.h} onPointerDown={tap} aria-label="Video frame. Tap the points in order." /></div>
          <p className="small" role="status">{busy != null ? `Tracking ${busy}%` : res ? "Done" : PROMPT[step]}</p>
          {step === "load" && busy == null && !res && <button className="btn" onClick={loadIsRef}>The reference plate is the load</button>}
          <div className="row wrap">
            <label className="field" style={{ flex: "1 1 140px" }}><span>Start {range[0].toFixed(1)} s</span><input type="range" min={0} max={dim.dur} step={0.1} value={range[0]} disabled={busy != null} onChange={(e) => { const v = Math.min(Number(e.target.value), range[1] - 0.5); setRange([v, range[1]]); clear(); void showFrame(v); }} /></label>
            <label className="field" style={{ flex: "1 1 140px" }}><span>End {range[1].toFixed(1)} s</span><input type="range" min={0} max={dim.dur} step={0.1} value={range[1]} disabled={busy != null} onChange={(e) => setRange([range[0], Math.max(Number(e.target.value), range[0] + 0.5)])} /></label>
          </div>
          <div className="row wrap"><button className="btn primary" disabled={step !== "ready" || busy != null} onClick={run}>Track both points</button><button className="btn ghost" disabled={busy != null} onClick={() => { clear(); void showFrame(range[0]); }}>Re-mark</button></div>
        </>
      )}
      {msg && <p className="small" role="status">{msg}</p>}
      {res && (
        <section className="panel stack" style={{ padding: 16 }} aria-label="Lever result">
          <div className="row between wrap" style={{ gap: 16 }}>
            <div><div className="faint xs">Load rises</div><div className="num" style={{ fontFamily: "var(--display)", fontWeight: 600, fontSize: "2rem", lineHeight: 1 }}>{f1(res.rise)} cm</div></div>
            <div><div className="faint xs">You travel</div><div className="num" style={{ fontFamily: "var(--display)", fontWeight: 600, fontSize: "2rem", lineHeight: 1 }}>{f1(res.travel)} cm</div></div>
            <div><div className="faint xs">Ratio</div><div className="num" style={{ fontFamily: "var(--display)", fontWeight: 600, fontSize: "2rem", lineHeight: 1 }}>{f2(res.ratio)}</div></div>
          </div>
          <p className="small" role="status"><b>{verdict}</b> From {res.reps.length} {res.reps.length === 1 ? "rep" : "reps"}. Friction and the weight of the moving parts are not counted.</p>
          <div className="field"><span>Plates on the machine (kg)</span><DecBox value={plates} empty min={1} max={1000} label="Plate load in kg" onCommit={setPlates} /></div>
          <p className="faint xs">Along the push, from the start (left) to the end (right).</p>
          {meas && <LeverCurves ma={meas} plates={plates} />}
          {joints && meas && !meas.joints && <p className="small">No joint angles were read. Keep your whole body in view and try again.</p>}
          {!exercise && !onApply && (
            <label className="field"><span>Save the curves to</span>
              <select className="input" value={saveTo} onChange={(e) => setSaveTo(e.target.value)}>
                <option value="">Choose an exercise</option>
                {Object.keys(library).sort().map((k) => <option key={k} value={k}>{k}</option>)}
              </select></label>
          )}
          <div className="row wrap">
            {(onApply || saveTo) && <button className="btn primary" onClick={apply}>{onApply ? "Use these curves" : `Save for ${saveTo}`}</button>}
            <button className="btn" onClick={csv}><Download size={18} /> Export CSV</button>
          </div>
        </section>
      )}
    </div>
  );
}

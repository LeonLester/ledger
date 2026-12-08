import { useEffect, useMemo, useRef, useState } from "react";
import { Download, Video } from "lucide-react";
import { useStore } from "../store";
import { PLATE_M, Tracker, type Pt } from "../lib/barpath";
import { BINS, jointProfile, leverCsv, leverGeometry, leverProfile, pivotCheck, torqueNm, type JointFrame, type LeverResult } from "../lib/leverpath";
import { JOINTS, LM, bestSide, jointAngle, type JointId } from "../lib/joints";
import { loadPose } from "../lib/pose";
import type { JointCurve, MechSpec } from "../types";
import { DecBox, LineChart, Seg } from "./common";
import { useClip } from "./clip";
import { SURE, usePlate } from "./plate";
import { PointPicker, type Line, type Mark } from "./PointPicker";

const FPS = 30;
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
          {plates ? (
            <table className="t"><thead><tr><th>Joint</th><th>Angle</th><th>Peak torque</th><th>At</th></tr></thead><tbody>
              {ma.joints.map((x) => {
                const tq = x.arm.map((a, q) => torqueNm(ma.prof![q] * plates, a)), top = Math.max(...tq);
                return <tr key={x.id}><td>{jointName(x.id)}</td><td className="num">{Math.round(x.ang[0])}° to {Math.round(x.ang[BINS - 1])}°</td><td className="num">{Math.round(top)} N·m</td><td className="num">{pct(tq.indexOf(top))}</td></tr>;
              })}
            </tbody></table>
          ) : null}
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

type XY = [number, number];
type Role = "plate" | "load" | "pivot" | "push";
const ROLES: { id: Role; label: string; color: string; optional?: boolean }[] = [
  { id: "plate", label: "Scale plate", color: "#2f6bff" },
  { id: "load", label: "Load", color: "#35b36b" },
  { id: "pivot", label: "Pivot", color: "#c76bff", optional: true },
  { id: "push", label: "Where you push", color: "#f2a230" },
];
const roleOf = (id: Role) => ROLES.find((r) => r.id === id)!;
const HELP: Record<Role, string> = {
  plate: "Any plate in the frame, loaded or not. A 45 cm plate sets the scale. Drag the centre dot to move the ring and the edge dot to fit it to the rim.",
  load: "The point that carries the weight, for example the centre of the loaded plate. Zoom in to place it exactly.",
  pivot: "Optional. The axle or bolt the arm turns about. Zoom in and tap it, or skip and the app works it out from how the arm moves.",
  push: "Where you push or pull: the shoulder pad, your shoe or the handle. The point you push counts for the whole distance it travels.",
};

/**
 * Measures how hard a machine really is, from one side-on video. Four things are marked on the first frame: a plate for scale, the load,
 * the pivot the arm turns about (optional, it can be found from the movement) and the point you push. The load is tracked for its vertical rise and the
 * push point for the distance it travels. The ratio is the mechanical advantage, and it is read at ten places along the stroke. With the body in view
 * the angle of each joint and the torque the load puts on it are read too.
 */
export function LeverVideoTool({ exercise, onApply }: { exercise?: string; onApply?: (ma: MechSpec) => void }) {
  const { setExercise, say } = useStore();
  const clip = useClip();
  const { vid, src, dim, range, setRange, version } = clip;
  const plate = usePlate(Math.max(10, dim.h * 0.1));
  const [role, setRole] = useState<Role>("plate");
  const [load, setLoad] = useState<XY | null>(null);
  const [loadR, setLoadR] = useState(0);
  const [pivot, setPivot] = useState<XY | null>(null);
  const [push, setPush] = useState<XY | null>(null);
  const [sug, setSug] = useState<{ label: string; p: XY }[]>([]);
  const [focus, setFocus] = useState<{ x: number; y: number; zoom: number; key: number } | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [res, setRes] = useState<LeverResult | null>(null);
  const [tr, setTr] = useState<{ L: Pt[]; F: Pt[]; cm: number } | null>(null);
  const [plates, setPlates] = useState<number | null>(100);
  const [joints, setJoints] = useState(true);
  const [saveTo, setSaveTo] = useState(exercise ?? "");
  const [meas, setMeas] = useState<MechSpec | null>(null);
  const library = useStore((st) => st.library);
  const [msg, setMsg] = useState("");
  const poseRef = useRef<Awaited<ReturnType<typeof loadPose>> | null>(null);
  useEffect(() => () => { poseRef.current?.close(); poseRef.current = null; }, []);

  const clear = () => { plate.clear(); setLoad(null); setLoadR(0); setPivot(null); setPush(null); setSug([]); setRole("plate"); setRes(null); setTr(null); setMeas(null); setMsg(""); };
  const frameAt = async (t: number) => {
    await clip.showFrame(t);
    const cs = plate.find(clip.grab(), true);
    setMsg(cs[0] && cs[0].score >= SURE ? "" : "No plate found on this frame. Tap the plate centre, then drag the edge dot to the rim.");
  };
  const onFile = (file: File | undefined) => { if (!file) return; clear(); clip.onFile(file); };
  useEffect(() => { if (dim.w && src) void frameAt(range[0]); /* eslint-disable-next-line */ }, [dim.w, src]);

  const at = (r: Role): XY | null => (r === "plate" ? (plate.circle ? [plate.circle.x, plate.circle.y] : null) : r === "load" ? load : r === "pivot" ? pivot : push);
  const pickRole = (r: Role) => {
    setRole(r);
    const p = at(r);
    if (p) setFocus({ x: p[0], y: p[1], zoom: r === "plate" ? 1 : 2.5, key: Date.now() });
  };
  const nextRole = () => { const i = ROLES.findIndex((q) => q.id === role); pickRole(ROLES[Math.min(ROLES.length - 1, i + 1)].id); };
  const onChange = (id: string, v: { x: number; y: number; r?: number }) => {
    if (id === "plate") plate.change(v);
    else if (id === "load") { setLoad([v.x, v.y]); setLoadR(0); }
    else if (id === "pivot") setPivot([v.x, v.y]);
    else if (id === "push") setPush([v.x, v.y]);
  };
  const loadFrom = (c: { x: number; y: number; r: number }) => { setLoad([c.x, c.y]); setLoadR(c.r); setFocus({ x: c.x, y: c.y, zoom: 1, key: Date.now() }); };
  const platesElse = plate.cands.filter((c) => !plate.circle || Math.hypot(c.x - plate.circle.x, c.y - plate.circle.y) > plate.circle.r * 0.5);

  const suggest = async () => {
    try {
      setMsg("Loading body tracking");
      poseRef.current ??= await loadPose();
      const r = poseRef.current.detect(vid.current!, 1);
      setMsg("");
      if (!r) { setMsg("No body found on this frame. Tap the point yourself."); return; }
      const o = bestSide(r.lm) === "R" ? 1 : 0;
      const pt = (label: string, idx: number) => { const p = r.lm[idx + o]; return p && (p.v ?? 1) > 0.4 ? { label, p: [p.x * dim.w, p.y * dim.h] as XY } : null; };
      setSug([pt("Foot", LM.foot), pt("Knee", LM.knee), pt("Hip", LM.hip), pt("Shoulder", LM.shoulder), pt("Hand", LM.wrist)].filter((x): x is { label: string; p: XY } => !!x));
    } catch { setMsg("Body tracking did not start on this device. Tap the point yourself."); }
  };

  const ready = !!plate.circle && !!load && !!push;
  const run = async () => {
    const ref = plate.circle;
    if (!ref || !load || !push) return;
    setMsg(""); setRes(null); setTr(null);
    const t0 = range[0], n = Math.floor((range[1] - t0) * FPS), rad = ref.r;
    if (n < 10) { setMsg("Pick at least a third of a second."); return; }
    await clip.showFrame(t0);
    let fr = clip.grab();
    const tl = new Tracker(fr, load[0], load[1], loadR || Math.max(14, rad * 0.6));
    const tf = new Tracker(fr, push[0], push[1], Math.max(14, rad * 0.6));
    let pose = poseRef.current;
    if (joints && !pose) { try { setMsg("Loading body tracking"); pose = poseRef.current = await loadPose(); setMsg(""); } catch { setMsg("Body tracking did not start, so joints are skipped."); } }
    if (!joints) pose = null;
    const raw: ({ lm: { x: number; y: number }[]; ang: Partial<Record<JointId, number>> } | null)[] = [];
    let side: "L" | "R" | null = null;
    const readPose = (k: number) => {
      const r = pose ? pose.detect(vid.current!, k * 40 + 1000) : null;
      if (!r) { raw.push(null); return; }
      side ??= bestSide(r.lm);
      const ang: Partial<Record<JointId, number>> = {};
      for (const j of JOINTS) { const a = jointAngle(r.world, j.id, side); if (a != null && (r.lm[LM[j.b] + (side === "R" ? 1 : 0)]?.v ?? 1) > 0.4) ang[j.id] = a; }
      raw.push({ lm: r.lm, ang });
    };
    readPose(0);
    const L: Pt[] = [{ t: 0, x: load[0], y: load[1] }], F: Pt[] = [{ t: 0, x: push[0], y: push[1] }];
    let lost = 0;
    for (let k = 1; k <= n; k++) {
      await clip.seek(t0 + k / FPS); fr = clip.grab();
      const a = tl.step(fr), b = tf.step(fr);
      L.push({ t: k / FPS, x: a.x, y: a.y }); F.push({ t: k / FPS, x: b.x, y: b.y });
      readPose(k);
      lost = a.quality < 0.4 || b.quality < 0.4 ? lost + 1 : 0;
      if (lost > 10) { L.splice(L.length - 10); F.splice(F.length - 10); setMsg("Lost a point partway. The part up to there is used."); break; }
      if (k % 6 === 0) { setBusy(Math.round((k / n) * 100)); await new Promise((ok) => setTimeout(ok)); }
    }
    setBusy(null);
    pose?.close(); poseRef.current = null;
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
    await clip.showFrame(t0);
    setTr({ L, F, cm }); setRes(out); setRole("pivot");
    if (!out) setMsg("No full push found. Check both points stayed on target and the clip covers whole reps.");
  };

  // what the tracks say about the lever itself. Moving the pivot mark after tracking updates this at once.
  const geo = useMemo(() => (tr && res ? leverGeometry(tr.L, tr.F, tr.cm, pivot) : null), [tr, res, pivot]);
  const chk = useMemo(() => (tr && res && geo ? pivotCheck(res, tr.L, tr.F, geo.pivot) : null), [tr, res, geo]);
  const agree = chk && res ? chk.reduce((t, v, q) => t + Math.abs(v - res.prof[q]), 0) / chk.length / Math.max(0.05, res.ratio) : null;

  const c = plate.circle;
  const pvt: XY | null = pivot ?? geo?.pivot ?? null;
  const marks: Mark[] = [
    { id: "plate", kind: "circle", x: c?.x ?? 0, y: c?.y ?? 0, r: c?.r, color: roleOf("plate").color, label: "Scale plate", empty: !c },
    { id: "load", kind: "point", x: load?.[0] ?? 0, y: load?.[1] ?? 0, color: roleOf("load").color, label: "Load", empty: !load },
    { id: "pivot", kind: "point", x: pvt?.[0] ?? 0, y: pvt?.[1] ?? 0, color: roleOf("pivot").color, label: pivot ? "Pivot" : "Pivot (found)", empty: !pvt },
    { id: "push", kind: "point", x: push?.[0] ?? 0, y: push?.[1] ?? 0, color: roleOf("push").color, label: "Push", empty: !push },
  ];
  const lines: Line[] = [];
  if (tr && res) {
    lines.push({ pts: tr.L.map((p) => [p.x, p.y]), color: roleOf("load").color, width: 3 }, { pts: tr.F.map((p) => [p.x, p.y]), color: roleOf("push").color, width: 3 });
    if (geo) for (const i of [0, Math.min(tr.L.length - 1, res.reps[0]?.b ?? 0)]) lines.push({ pts: [[tr.L[i].x, tr.L[i].y], [geo.pivot[0], geo.pivot[1]], [tr.F[i].x, tr.F[i].y]], color: roleOf("pivot").color, width: 2 });
  }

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
  const locked = busy != null;
  const status = locked ? `Tracking ${busy}%` : res ? "Done. Drag the pivot to refine it, or pinch to zoom." : HELP[role];

  return (
    <div className="stack">
      <p className="dim small">Film from the side with the camera still, and the plate, the load, the pivot and the point you push all in view. Mark each one on the first frame: the plate is found for you, and you can zoom in to place the others exactly.</p>
      <label className="row" style={{ gap: 8 }}><input type="checkbox" checked={joints} onChange={(e) => setJoints(e.target.checked)} /><span className="small">Also read joint angles and the torque the load puts on each joint (slower)</span></label>
      <div className="row wrap">
        <label className="btn"><Video size={18} /> Choose video<input type="file" accept="video/*" hidden onChange={(e) => onFile(e.target.files?.[0])} /></label>
        <label className="btn ghost"><Video size={18} /> Record video<input type="file" accept="video/*" capture="environment" hidden onChange={(e) => onFile(e.target.files?.[0])} /></label>
      </div>
      {src && <video ref={vid} src={src} muted playsInline preload="auto" onLoadedMetadata={clip.onMeta} style={{ display: "none" }} />}
      {src && dim.w > 0 && (
        <>
          <div className="row wrap" role="group" aria-label="What to mark" style={{ gap: 8 }}>
            {ROLES.map((r) => {
              const set = r.id === "pivot" ? !!pvt : !!at(r.id);
              return (
                <button key={r.id} type="button" className={`pill ${role === r.id ? "acc" : ""}`} aria-pressed={role === r.id} disabled={locked} onClick={() => pickRole(r.id)} style={{ minHeight: 40, fontSize: ".85rem", padding: "2px 12px" }}>
                  <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: 99, background: set ? r.color : "transparent", border: `2px solid ${r.color}` }} />
                  {r.label}{r.optional ? " (optional)" : ""}{set ? ", set" : ""}
                </button>
              );
            })}
          </div>
          <PointPicker source={vid.current} version={version} w={dim.w} h={dim.h} marks={marks} lines={lines} active={locked ? null : role} onChange={onChange}
            candidates={locked || res ? [] : plate.cands} onCandidate={plate.choose} focus={focus} label={`Video frame. Placing: ${roleOf(role).label}.`} />
          <p className="small" role="status">{status}</p>
          {!res && !locked && (
            <div className="row wrap">
              {role === "plate" && <><button className="btn sm" onClick={() => void frameAt(range[0])}>Find plate again</button>{plate.cands.length > 1 && <button className="btn sm ghost" onClick={plate.next}>Next plate</button>}</>}
              {role === "load" && <>
                {c && <button className="btn sm" onClick={() => loadFrom(c)}>The scale plate is the load</button>}
                {platesElse.map((q, k) => <button key={k} className="btn sm" onClick={() => loadFrom(q)}>Use the other plate{platesElse.length > 1 ? ` ${k + 1}` : ""}</button>)}
              </>}
              {role === "pivot" && <button className="btn sm" onClick={() => { setPivot(null); nextRole(); }}>Skip, find it from the movement</button>}
              {role === "push" && <>
                <button className="btn sm" onClick={suggest}>Find my body</button>
                {sug.map((q) => <button key={q.label} className="btn sm" onClick={() => { setPush(q.p); setFocus({ x: q.p[0], y: q.p[1], zoom: 2, key: Date.now() }); }}>{q.label}</button>)}
              </>}
              {role !== "push" && <button className="btn sm primary" disabled={!at(role) && !roleOf(role).optional} onClick={nextRole}>Next: {ROLES[Math.min(ROLES.length - 1, ROLES.findIndex((q) => q.id === role) + 1)].label}</button>}
            </div>
          )}
          <div className="row wrap">
            <label className="field" style={{ flex: "1 1 140px" }}><span>Start {range[0].toFixed(1)} s</span><input type="range" min={0} max={dim.dur} step={0.1} value={range[0]} disabled={locked} onChange={(e) => { const v = Math.min(Number(e.target.value), range[1] - 0.5); setRange([v, range[1]]); clear(); void frameAt(v); }} /></label>
            <label className="field" style={{ flex: "1 1 140px" }}><span>End {range[1].toFixed(1)} s</span><input type="range" min={0} max={dim.dur} step={0.1} value={range[1]} disabled={locked} onChange={(e) => setRange([range[0], Math.max(Number(e.target.value), range[0] + 0.5)])} /></label>
          </div>
          <div className="row wrap"><button className="btn primary" disabled={!ready || locked || !!res} onClick={run}>Track both points</button><button className="btn ghost" disabled={locked} onClick={() => { clear(); void frameAt(range[0]); }}>Start over</button></div>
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
          <div className="stack" style={{ gap: 6 }} aria-label="The lever">
            <b className="small">The lever</b>
            {geo ? (
              <>
                <p className="small">{geo.rigid ? `It turns about one pivot${geo.source === "fitted" ? ", found from the two paths" : ""}.` : "The arms change length as it moves, so this is not a single arm on a pivot (a cable, sled or sliding carriage)."} The load sits {f1(geo.loadArm)} cm from the pivot and you push {f1(geo.userArm)} cm from it. The arm swings {f1(Math.abs(geo.sweep))}°, starting {f1(Math.abs(geo.from))}° {geo.from < 0 ? "below" : "above"} horizontal.</p>
                {geo.off != null && geo.off > Math.max(4, geo.loadArm * 0.12) && <p className="small">Your pivot mark is {f1(geo.off)} cm from where the two paths say it is. Zoom in on the axle and drag it, or <button className="btn sm ghost" style={{ display: "inline-flex" }} onClick={() => setPivot(null)}>use the found pivot</button>.</p>}
                {agree != null && <p className="small">{agree < 0.15 ? "Check: the pivot geometry gives the same curve as the measurement." : "Check: the pivot geometry gives a different curve. Either the pivot is misplaced or you do not push at right angles to the arm."}</p>}
              </>
            ) : <p className="small">No single pivot was found. Either the load and your hand move in straight lines, or the arc is too short to fit. Mark the pivot yourself to see arm lengths.</p>}
          </div>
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

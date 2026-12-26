import { Heart } from "lucide-react";
import { connectHr, disconnectHr, summarize, useHr } from "../lib/hr";
import { useStore } from "../store";

/** Live heart rate in a session: one line, a connect button until a sensor is paired. */
export function HeartRateChip() {
  const hr = useHr();
  const say = useStore((s) => s.say);
  if (hr.status === "live") {
    const s = summarize(hr.samples);
    return (
      <div className="hr-chip" role="status" aria-label="Heart rate">
        <Heart size={16} color="var(--red)" fill={hr.bpm ? "var(--red)" : "none"} aria-hidden="true" />
        <b className="num">{hr.bpm ?? "--"}</b><span className="faint xs">bpm</span>
        {s && <span className="faint xs num">avg {s.avg}, max {s.max}</span>}
        <span className="faint xs" style={{ marginLeft: "auto" }}>{hr.name}</span>
        <button className="btn ghost sm" onClick={() => void disconnectHr()}>Disconnect</button>
      </div>
    );
  }
  return (
    <button className="hr-chip hr-off" disabled={hr.status === "connecting"} onClick={() => void connectHr().then(() => { const e = useHr.getState().error; if (e) say(e); })}>
      <Heart size={16} aria-hidden="true" /><span>{hr.status === "connecting" ? "Connecting" : "Connect a heart rate sensor"}</span>
    </button>
  );
}

/** Setup and honest limits, for More. */
export function HeartRateSettings() {
  const hr = useHr();
  return (
    <section className="stack">
      <p className="dim small">Show your live heart rate while you train, with the session average and peak saved on the session. This works with any Bluetooth device that shares heart rate the standard way: chest straps do, and so does a watch with a heart rate sharing mode.</p>
      <ol className="small" style={{ margin: 0, paddingLeft: 20 }}>
        <li>On the watch, turn on heart rate sharing or broadcast, if it has one, and keep it near the phone.</li>
        <li>Open a session and tap Connect a heart rate sensor, or connect here.</li>
        <li>Pick the watch in the list.</li>
      </ol>
      <p className="faint xs">Not confirmed on the Nothing CMF watch yet. If it does not appear in the list, it does not offer the standard heart rate service and needs its own app for that data. A strap will always work.</p>
      {hr.status === "live" ? <div className="item"><span className="small">Connected to <b>{hr.name}</b>{hr.bpm ? `, ${hr.bpm} bpm` : ""}</span><button className="btn sm" onClick={() => void disconnectHr()}>Disconnect</button></div>
        : <button className="btn" style={{ justifySelf: "start" }} disabled={hr.status === "connecting"} onClick={() => void connectHr()}>{hr.status === "connecting" ? "Connecting" : "Connect a sensor"}</button>}
      {hr.error && <p role="alert" style={{ color: "var(--red)", margin: 0 }}>{hr.error}</p>}
    </section>
  );
}

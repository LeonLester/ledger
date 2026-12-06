import { Library } from "./Library";
import { LeverTool } from "./Lever";
import { LiveResistanceTool } from "./LiveResistance";
import { LeverVideoTool } from "./LeverVideo";
import { LivePoseTool } from "./LivePose";

export function Exercises() {
  return (
    <div className="stack-lg">
      <div className="page-head"><div><h1>Exercises</h1><p className="sub">Your library: muscles, units, effort type and machine geometry.</p></div></div>
      <Library />
    </div>
  );
}

export function Machines() {
  return (
    <div className="stack-lg">
      <div className="page-head"><div><h1>Machines</h1><p className="sub">Effective resistance at the bottom and top of a rep, from the lever geometry. Save it to an exercise from its ruler icon in a session.</p></div></div>
      <section className="panel stack" style={{ padding: 16 }} aria-label="Mechanical advantage"><LeverTool /></section>
      <section className="panel stack" style={{ padding: 16 }} aria-label="Lever from video"><h2 style={{ margin: 0 }}>Measure a machine from video</h2><LeverVideoTool /></section>
      <section className="panel stack" style={{ padding: 16 }} aria-label="Live resistance"><h2 style={{ margin: 0 }}>Live resistance</h2><LiveResistanceTool /></section>
      <section className="panel stack" style={{ padding: 16 }} aria-label="Live pose"><h2 style={{ margin: 0 }}>Live joint angles and bar path</h2><LivePoseTool /></section>
    </div>
  );
}

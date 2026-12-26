import { Check, FilePlus2, FileUp } from "lucide-react";
import { useStore } from "../store";
import { mesoLabel } from "../lib/selectors";
import { Sheet } from "./common";

/** The week to open on when switching to a program: the last week that has a logged session, else the first. */
export function resumeWeek(mesoId: string, sessions: { meso: string; week: number }[]): number {
  return Math.max(1, ...sessions.filter((s) => s.meso === mesoId).map((s) => s.week));
}

/** Every program in one list: tap one to make it the active program, or start or import another. */
export function ProgramSwitcher({ viewing, onView, onNew, onImport, onClose }: { viewing: string; onView: (id: string, week: number) => void; onNew?: () => void; onImport?: () => void; onClose: () => void }) {
  const { mesos, sessions, settings, setSettings, say } = useStore();
  const rows = [...mesos].reverse();
  return (
    <Sheet title="Programs" onClose={onClose}>
      <div className="stack">
        <div className="panel list">
          {rows.map((m) => {
            const active = m.id === settings.activeMeso;
            const logged = sessions.filter((s) => s.meso === m.id && s.status === "done").length;
            const wk = resumeWeek(m.id, sessions);
            return (
              <button key={m.id} className="sess-row" aria-current={m.id === viewing ? "true" : undefined} onClick={() => {
                if (!active) { setSettings({ activeMeso: m.id, week: wk }); say(`${mesoLabel(m.name)} is now your active program`); }
                onView(m.id, active ? settings.week : wk); onClose();
              }}>
                <div><div className="name">{mesoLabel(m.name)}</div><div className="dim small">{m.weeks.length} weeks, {logged} session{logged === 1 ? "" : "s"} logged{!active && logged ? `, resumes at week ${wk}` : ""}</div></div>
                {active ? <span className="pill acc"><Check size={14} /> Active</span> : <span className="pill">Switch</span>}
              </button>
            );
          })}
        </div>
        <div className="row wrap">
          <button className="btn primary" onClick={() => { onClose(); if (onNew) onNew(); else window.dispatchEvent(new CustomEvent("ledger:tab", { detail: "plan" })); }}><FilePlus2 size={16} /> {onNew ? "New program" : "New program in Plan"}</button>
          {onImport && <button className="btn" onClick={() => { onClose(); onImport(); }}><FileUp size={16} /> Import from file</button>}
        </div>
        <p className="faint xs">Switching keeps every log. Your next session comes from the active program.</p>
      </div>
    </Sheet>
  );
}

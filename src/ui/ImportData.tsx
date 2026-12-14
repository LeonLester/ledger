import { useState } from "react";
import { Upload, AlertCircle, CheckCircle } from "lucide-react";
import { TransformClient } from "../transformApi";

export function ImportData() {
  const [programFile, setProgramFile] = useState<File | null>(null);
  const [sessionsFile, setSessionsFile] = useState<File | null>(null);
  const [bodyFile, setBodyFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; imported: number; summary: any } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>, setter: (f: File | null) => void) => {
    if (e.target.files?.length) {
      setter(e.target.files[0]);
    }
  };

  const handleImport = async () => {
    if (!programFile && !sessionsFile && !bodyFile) {
      setError("Select at least one file to import");
      return;
    }

    setLoading(true);
    setError(null);
    setResult(null);

    try {
      let program: any = null;
      let sessions: any[] = [];
      let bodyLog: any[] = [];

      if (programFile) {
        const content = await TransformClient.readFile(programFile);
        program = JSON.parse(content);
      }

      if (sessionsFile) {
        const content = await TransformClient.readFile(sessionsFile);
        const data = JSON.parse(content);
        sessions = data.sessions || [];
      }

      if (bodyFile) {
        const content = await TransformClient.readFile(bodyFile);
        const data = JSON.parse(content);
        bodyLog = data.entries || [];
      }

      const importResult = await TransformClient.importData(program, sessions, bodyLog);
      setResult(importResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Import failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="panel stack" style={{ padding: 10 }}>
      <h2>Import Training Data</h2>
      <p className="dim small" style={{ marginTop: 0 }}>
        Upload your program, sessions log, and/or body measurements to import them directly.
      </p>

      <div className="stack" style={{ gap: 12 }}>
        {/* Program file */}
        <div>
          <label className="field" style={{ marginBottom: 8 }}>
            <span className="xs">Program File (JSON)</span>
            <div
              className="input"
              style={{
                padding: "8px 12px",
                display: "flex",
                gap: 8,
                alignItems: "center",
                cursor: "pointer",
                background: programFile ? "var(--ok-bg)" : "inherit",
              }}
            >
              <Upload size={16} />
              <span style={{ fontSize: "0.9em" }}>{programFile?.name || "Select program file"}</span>
              <input
                type="file"
                accept=".json"
                onChange={(e) => handleFileSelect(e, setProgramFile)}
                style={{ display: "none" }}
              />
            </div>
          </label>
        </div>

        {/* Sessions file */}
        <div>
          <label className="field" style={{ marginBottom: 8 }}>
            <span className="xs">Sessions Log (JSON)</span>
            <div
              className="input"
              style={{
                padding: "8px 12px",
                display: "flex",
                gap: 8,
                alignItems: "center",
                cursor: "pointer",
                background: sessionsFile ? "var(--ok-bg)" : "inherit",
              }}
            >
              <Upload size={16} />
              <span style={{ fontSize: "0.9em" }}>{sessionsFile?.name || "Select sessions file"}</span>
              <input
                type="file"
                accept=".json"
                onChange={(e) => handleFileSelect(e, setSessionsFile)}
                style={{ display: "none" }}
              />
            </div>
          </label>
        </div>

        {/* Body file */}
        <div>
          <label className="field" style={{ marginBottom: 8 }}>
            <span className="xs">Body Log (JSON)</span>
            <div
              className="input"
              style={{
                padding: "8px 12px",
                display: "flex",
                gap: 8,
                alignItems: "center",
                cursor: "pointer",
                background: bodyFile ? "var(--ok-bg)" : "inherit",
              }}
            >
              <Upload size={16} />
              <span style={{ fontSize: "0.9em" }}>{bodyFile?.name || "Select body log file"}</span>
              <input
                type="file"
                accept=".json"
                onChange={(e) => handleFileSelect(e, setBodyFile)}
                style={{ display: "none" }}
              />
            </div>
          </label>
        </div>

        {error && (
          <div style={{ display: "flex", gap: 8, padding: "8px 12px", background: "var(--err-bg)", borderRadius: 4, color: "var(--err)" }}>
            <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
            <span style={{ fontSize: "0.9em" }}>{error}</span>
          </div>
        )}

        {result && (
          <div style={{ display: "flex", gap: 8, padding: "8px 12px", background: "var(--ok-bg)", borderRadius: 4, color: "var(--ok)" }}>
            <CheckCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
            <div style={{ fontSize: "0.9em" }}>
              <div>✅ Import successful! Imported {result.imported} items</div>
              <div style={{ marginTop: 4, opacity: 0.8 }}>
                Programs: {result.summary.program} | Sessions: {result.summary.sessions} | Body entries: {result.summary.bodyEntries}
              </div>
            </div>
          </div>
        )}

        <button className="btn primary" onClick={handleImport} disabled={loading || (!programFile && !sessionsFile && !bodyFile)}>
          {loading ? "Importing..." : "Import Data"}
        </button>
      </div>

      <div style={{ padding: "12px", background: "var(--surface-elevated)", borderRadius: 4, marginTop: 16 }}>
        <div className="small" style={{ marginBottom: 8 }}>
          <b>Files needed:</b>
        </div>
        <ul style={{ margin: 0, paddingLeft: 20, fontSize: "0.85em", opacity: 0.7 }}>
          <li>Program file: Contains your training block structure</li>
          <li>Sessions log: Contains all logged sessions with weights and reps</li>
          <li>Body log: Contains weight and body composition measurements</li>
        </ul>
      </div>
    </section>
  );
}

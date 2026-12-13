import { useMemo, useState } from "react";
import { ExternalLink, Trash2 } from "lucide-react";
import { api } from "../api";
import { useStore } from "../store";
import { cleanUrl, hostOf, openLink } from "../lib/links";
import type { ClientView } from "../lib/view";
import type { FormLink } from "../types";
import { Combo } from "./common";

/** The form review videos a coach keeps for one client: a table with many links per exercise, newest first. */
export function FormReviews({ client, reload }: { client: ClientView; reload: () => Promise<void> }) {
  const say = useStore((s) => s.say);
  const [exercise, setExercise] = useState("");
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState("");
  const names = useMemo(() => {
    const lib = Object.keys(((client.data.kv ?? []).find((r) => r.__id === "library")?.value ?? {}) as object);
    return [...new Set([...lib, ...client.forms.map((f) => f.exercise)])].sort();
  }, [client]);
  const groups = useMemo(() => {
    const by = new Map<string, FormLink[]>();
    for (const f of client.forms) if (!filter || f.exercise === filter) by.set(f.exercise, [...(by.get(f.exercise) ?? []), f]);
    return [...by].sort((a, b) => a[0].localeCompare(b[0]));
  }, [client.forms, filter]);
  const used = useMemo(() => [...new Set(client.forms.map((f) => f.exercise))].sort(), [client.forms]);

  const add = async () => {
    const clean = cleanUrl(url);
    if (!exercise.trim()) { say("Choose the exercise first."); return; }
    if (!clean) { say("That is not a web link. Paste the full address, for example https://youtu.be/..."); return; }
    setBusy(true);
    try {
      await api(`/api/coach/clients/${client.id}/forms`, { exercise: exercise.trim(), url: clean, title: title.trim(), note: note.trim() });
      setUrl(""); setTitle(""); setNote("");
      say(`Link saved for ${client.name}`);
      await reload();
    } catch (e) { say((e as Error).message); } finally { setBusy(false); }
  };
  const del = async (f: FormLink) => {
    if (!confirm(`Delete this link for ${f.exercise}? ${client.name} will no longer see it.`)) return;
    try { await api(`/api/coach/clients/${client.id}/forms`, { id: f.id }, "DELETE"); await reload(); } catch (e) { say((e as Error).message); }
  };

  return (
    <div className="stack-lg">
      <section className="panel stack" style={{ padding: 10 }}>
        <div><h3>Add a form review link</h3><p className="dim small">A video of {client.name}'s lift, or a demo to copy. {client.name} sees it on that exercise in their session. Add as many as you like per exercise.</p></div>
        <div className="field"><span>Exercise</span><Combo names={names} label="Exercise" value={exercise} onPick={setExercise} /></div>
        <label className="field"><span>Link</span><input className="input" inputMode="url" autoCapitalize="none" autoCorrect="off" maxLength={300} placeholder="https://youtu.be/..." value={url} onChange={(e) => setUrl(e.target.value)} /></label>
        <label className="field"><span>Title (optional)</span><input className="input" maxLength={120} placeholder="Squat depth, 12 Mar" value={title} onChange={(e) => setTitle(e.target.value)} /></label>
        <label className="field"><span>Note for the client (optional)</span><input className="input" maxLength={500} placeholder="Knees track in on the way up. Push them out." value={note} onChange={(e) => setNote(e.target.value)} /></label>
        <button className="btn primary" style={{ justifySelf: "start" }} disabled={busy || !exercise.trim() || !url.trim()} onClick={() => void add()}>Save link</button>
      </section>

      <section className="panel stack" style={{ padding: 10 }}>
        <div className="row between wrap"><h3>Saved links</h3><span className="pill">{client.forms.length}</span></div>
        {used.length > 1 && (
          <select className="input" aria-label="Show exercise" value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="">All exercises</option>
            {used.map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        )}
        {client.forms.length === 0 && <p className="dim small">No links yet. Add the first one above.</p>}
        {groups.length > 0 && (
          <table className="t">
            <thead><tr><th>Exercise</th><th>Video</th><th>Added</th><th /></tr></thead>
            <tbody>
              {groups.map(([ex, rows]) => rows.map((f, i) => (
                <tr key={f.id}>
                  <td>{i === 0 ? <b>{ex}</b> : null}</td>
                  <td>
                    <button className="linkbtn" style={{ textAlign: "left" }} onClick={() => void openLink(f.url)}>{f.title || hostOf(f.url)} <ExternalLink size={13} aria-hidden="true" style={{ verticalAlign: "-2px" }} /></button>
                    {f.title && <div className="faint xs">{hostOf(f.url)}</div>}
                    {f.note && <div className="dim xs">{f.note}</div>}
                  </td>
                  <td className="faint xs" style={{ whiteSpace: "nowrap" }}>{new Date(f.created).toLocaleDateString("en-GB")}</td>
                  <td><button className="btn ghost icon sm act-remove" aria-label={`Delete link for ${ex}`} onClick={() => void del(f)}><Trash2 size={16} /></button></td>
                </tr>
              )))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}

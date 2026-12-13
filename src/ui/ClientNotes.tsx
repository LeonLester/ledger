import { useState } from "react";
import { Download, Trash2 } from "lucide-react";
import { api } from "../api";
import { useStore } from "../store";
import { NOTE_SECTIONS, MAX_NOTE } from "../lib/notes";
import { clientMarkdown, safeName, vaultFiles, type VaultClient } from "../lib/vault";
import { zip } from "../lib/zip";
import type { ClientView } from "../lib/view";

/** Hands a file to the browser or the Android WebView as a download. */
function save(name: string, data: BlobPart, type: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([data], { type }));
  a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
const stamp = () => new Date().toISOString().slice(0, 10);

/** Downloads every client of the coach as one Obsidian vault folder (a zip to unpack into the vault). Archived clients are included. */
export async function downloadVault(clients: { id: string }[], say: (m: string) => void) {
  try {
    const all: VaultClient[] = [];
    for (const c of clients) {
      const r = await api<{ client: { name: string; email: string }; data: VaultClient["data"]; forms?: VaultClient["forms"]; notes?: VaultClient["notes"] }>(`/api/coach/clients/${c.id}/data`);
      all.push({ name: r.client.name, email: r.client.email, data: r.data, forms: r.forms ?? [], notes: r.notes ?? [] });
    }
    save(`ledger-vault-${stamp()}.zip`, zip(vaultFiles(all)), "application/zip");
    say(`${all.length} client notes downloaded`);
  } catch (e) { say((e as Error).message); }
}

/** The coach's private notes on one client. The client never sees them and they are not part of the client's sync. */
export function ClientNotes({ client, reload }: { client: ClientView; reload: () => Promise<void> }) {
  const say = useStore((s) => s.say);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [entry, setEntry] = useState("");
  const [busy, setBusy] = useState(false);
  const saved = (key: string) => client.notes.find((n) => n.section === key)?.body ?? "";
  const shown = (key: string) => draft[key] ?? saved(key);
  const log = client.notes.filter((n) => n.section === "log").sort((a, b) => b.created - a.created);

  const post = async (section: string, body: string, then?: () => void) => {
    setBusy(true);
    try { await api(`/api/coach/clients/${client.id}/notes`, { section, body }); then?.(); await reload(); say("Saved"); } catch (e) { say((e as Error).message); } finally { setBusy(false); }
  };
  const drop = async (id: string) => {
    if (!confirm("Delete this entry?")) return;
    try { await api(`/api/coach/clients/${client.id}/notes`, { id }, "DELETE"); await reload(); } catch (e) { say((e as Error).message); }
  };

  return (
    <div className="stack-lg">
      <section className="panel stack" style={{ padding: 10 }}>
        <div><h3>Private notes on {client.name}</h3><p className="dim small">Only you see these. {client.name} cannot, and they never go to their app.</p></div>
        <div className="row wrap">
          <button className="btn" onClick={() => save(`${safeName(client.name)}.md`, clientMarkdown(client), "text/markdown")}><Download size={16} /> Download for Obsidian</button>
        </div>
        <p className="faint xs">One note with these sections, the log, form links and recent training. Put it in your vault's Clients folder. Ledger is the master copy: an export replaces what is in the vault.</p>
      </section>

      {NOTE_SECTIONS.map((s) => (
        <section key={s.key} className="panel stack" style={{ padding: 16 }}>
          <label className="field"><span><b>{s.label}</b></span>
            <textarea className="input" style={{ minHeight: 96, padding: 8 }} maxLength={MAX_NOTE} placeholder={s.hint} value={shown(s.key)} onChange={(e) => setDraft({ ...draft, [s.key]: e.target.value })} /></label>
          {draft[s.key] !== undefined && draft[s.key] !== saved(s.key) && (
            <div className="row" style={{ gap: 8 }}>
              <button className="btn primary sm" disabled={busy} onClick={() => void post(s.key, draft[s.key], () => setDraft(({ [s.key]: _x, ...rest }) => rest))}>Save</button>
              <button className="btn ghost sm" onClick={() => setDraft(({ [s.key]: _x, ...rest }) => rest)}>Discard</button>
            </div>
          )}
        </section>
      ))}

      <section className="panel stack" style={{ padding: 10 }}>
        <div><h3>Log</h3><p className="dim small">Dated entries: how a session went, a new pain, a change at work.</p></div>
        <textarea className="input" style={{ minHeight: 72, padding: 8 }} maxLength={MAX_NOTE} aria-label="New log entry" placeholder="Add an entry" value={entry} onChange={(e) => setEntry(e.target.value)} />
        <button className="btn primary sm" style={{ justifySelf: "start" }} disabled={busy || !entry.trim()} onClick={() => void post("log", entry, () => setEntry(""))}>Add entry</button>
        {log.map((n) => (
          <div key={n.id} className="msg mine" style={{ justifySelf: "stretch", maxWidth: "100%" }}>
            <div className="row between" style={{ gap: 8 }}><div className="faint xs">{new Date(n.created).toLocaleDateString("en-GB")}</div><button className="btn ghost icon sm act-remove" aria-label="Delete entry" onClick={() => void drop(n.id)}><Trash2 size={16} /></button></div>
            {n.body}
          </div>
        ))}
        {log.length === 0 && <p className="faint xs">No entries yet.</p>}
      </section>
    </div>
  );
}

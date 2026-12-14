import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { muscleColor } from "../lib/groups";
import { isoDate } from "../lib/math";
import { resultLine } from "../lib/cardio";
import { watch } from "../live";
import { ClientProgram } from "./ClientProgram";
import { FormReviews } from "./FormReviews";
import { ClientNotes, downloadVault } from "./ClientNotes";
import { ClientReminders } from "./ClientReminders";
import { ArrowLeft, Copy, Download, RefreshCw } from "lucide-react";
import { EXPERIENCE, type Intake } from "./Account";
import { api } from "../api";
import { HOME } from "../native";
import { useStore } from "../store";
import { mesoLabel, setsLine } from "../lib/selectors";
import { LIVE_MAX_MS } from "../lib/liveNotice";
import { variantTag } from "../lib/mech";
import { useSync } from "../sync";
import { useViewing, type ClientView } from "../lib/view";
import { sortSessions } from "../lib/selectors";
import { workedSets, working } from "../lib/math";
import type { Meso, Session } from "../types";
import { Seg, Sheet } from "./common";
import { parseLogFile, parseProgramFile } from "../lib/programFile";
import { Progress } from "./Progress";
import { LogSheet } from "./LogSheet";
import { setsText } from "../lib/sheet";
import { ProgramBuilder, evenSplit } from "./Builder";
import { pumpLabels } from "../lib/progression";

interface Row { id: string; name: string; email: string; sessions: number; lastSync: number | null; lastDone: number | null; week: number; archived: boolean; flags: { kind: "bad" | "warn" | "acc"; text: string }[]; attention: number; live?: boolean }
const ago = (t: number | null) => { if (!t) return "never"; const d = Math.floor((Date.now() - t) / 864e5); return d <= 0 ? "today" : d === 1 ? "yesterday" : `${d} days ago`; };

/** a steady colour per client, taken from the muscle palette so it matches the rest of the app */
const AVATARS = ["Chest", "Back", "Shoulders", "Biceps", "Triceps", "Quads", "Hamstrings"];
const avatarColor = (id: string) => muscleColor(AVATARS[[...id].reduce((a, ch) => a + ch.charCodeAt(0), 0) % AVATARS.length]);
const initials = (n: string) => n.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("") || "?";

const OPEN_KEY = "ledger.coachOpen", TAB_KEY = "ledger.coachTab";
type ClientTab = "log" | "progress" | "sheet" | "program" | "form" | "reminders" | "notes" | "profile" | "assign";
const CLIENT_TABS: ClientTab[] = ["log", "progress", "sheet", "program", "form", "reminders", "notes", "profile", "assign"];

export function Coach() {
  const { user } = useSync();
  const say = useStore((s) => s.say);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [open, setOpenId] = useState<string | null>(() => { try { return sessionStorage.getItem(OPEN_KEY); } catch { return null; } });
  /** remembered for this tab, so a refresh or a screen reload keeps you on the client you were reading */
  const setOpen = useCallback((id: string | null) => { setOpenId(id); try { if (id) sessionStorage.setItem(OPEN_KEY, id); else { sessionStorage.removeItem(OPEN_KEY); sessionStorage.removeItem(TAB_KEY); } } catch { /* storage blocked */ } }, []);
  const [showArchived, setShowArchived] = useState(false);
  const [vault, setVault] = useState<{ enabled: boolean; repo: string | null } | null>(null);
  const [syncing, setSyncing] = useState(false);
  useEffect(() => { api<{ enabled: boolean; repo: string | null }>("/api/coach/vault").then(setVault).catch(() => setVault({ enabled: false, repo: null })); }, []);
  const syncVault = async () => {
    setSyncing(true);
    try {
      const r = await api<{ files: number; applied: number; conflicts: number }>("/api/coach/vault/sync", {});
      say(`Vault synced: ${r.applied} note${r.applied === 1 ? "" : "s"} changed from the vault${r.conflicts ? `, ${r.conflicts} to check (search for "Also edited in the vault")` : ""}`);
    } catch (e) { say((e as Error).message); } finally { setSyncing(false); }
  };
  const load = useCallback(() => api<{ clients: Row[] }>("/api/coach/clients").then((r) => setRows(r.clients)).catch((e) => say(e.message)), [say]);
  /** one function for the life of the screen: a new one on every render would reload the open client and wipe what you were typing */
  const closeClient = useCallback(() => setOpen(null), [setOpen]);
  useEffect(() => { if (!open) void load(); }, [open, load]);
  useEffect(() => { const h = () => { if (!open) void load(); }; window.addEventListener("ledger:poke", h); return () => window.removeEventListener("ledger:poke", h); }, [open, load]);
  if (open) return <ClientDetail id={open} archived={!!rows?.find((r) => r.id === open)?.archived} onBack={closeClient} />;
  return (
    <div className="stack-lg">
      <div className="page-head"><div><h1>Clients</h1><p className="sub">Athletes registered under you. Their logs sync to you automatically.</p></div></div>
      <section className="panel item" style={{ padding: 10 }}>
        <div><div className="faint xs">Your coach code</div><div className="name num" style={{ fontSize: "1.8rem", letterSpacing: ".12em" }}>{user?.invite}</div>
          <div className="dim small">Clients enter it when they sign up, or under More, Coach.</div></div>
        <div className="row"><button className="btn" onClick={() => { void navigator.clipboard?.writeText(user?.invite ?? ""); say("Code copied"); }}><Copy size={18} /> Code</button>
          <button className="btn" onClick={() => { void navigator.clipboard?.writeText(`${HOME}/#coach=${user?.invite ?? ""}`); say("Invite link copied"); }}><Copy size={18} /> Invite link</button></div>
      </section>
      {rows && rows.some((c) => c.attention > 0 && !c.archived) && <p className="faint xs" style={{ marginBottom: -12 }}>Clients who need you come first.</p>}
      <section className="panel list">
        {rows?.filter((c) => !c.archived).map((c) => (
          <button key={c.id} className="sess-row has-tile" onClick={() => setOpen(c.id)}>
            <span className="avatar" style={{ "--mc": avatarColor(c.id) } as CSSProperties} aria-hidden="true">{initials(c.name)}</span>
            <div>
              <div className="name">{c.name}</div>
              <div className="dim small">{c.week} this week, {c.sessions} logged{c.lastDone ? `, last ${ago(c.lastDone)}` : ""}</div>
              {c.flags.length > 0 && <div className="row wrap" style={{ gap: 8, marginTop: 8 }}>{c.flags.map((f) => <span key={f.text} className={`pill ${f.kind === "bad" ? "bad" : f.kind === "warn" ? "warn" : "acc"}`}>{f.text}</span>)}</div>}
            </div>
            {c.live ? <span className="pill live"><i className="live-dot" aria-hidden="true" />Live</span> : c.flags.length === 0 ? <span className="pill ok">On track</span> : null}
          </button>
        ))}
        {rows && rows.filter((c) => !c.archived).length === 0 && <div className="empty">No clients yet. Share your coach code or invite link.</div>}
        {!rows && <div className="empty">Loading</div>}
      </section>
      {rows && rows.length > 0 && <div className="stack" style={{ gap: 4 }}>
        <div className="row wrap">
          {vault?.enabled && <button className="btn sm primary" disabled={syncing} onClick={() => void syncVault()}><RefreshCw size={16} /> {syncing ? "Syncing" : "Sync Obsidian vault"}</button>}
          <button className="btn sm" onClick={() => void downloadVault(rows, say)}><Download size={16} /> Download vault</button>
        </div>
        <p className="faint xs">{vault?.enabled ? "Sync takes in what you edited in Obsidian and writes the latest notes to the vault. It also runs when you save a note, when the vault changes and every night. " : ""}Download gives one note per client as a zip to unpack into a vault.</p>
      </div>}
      {rows && rows.some((c) => c.archived) && <div className="stack">
        <button className="btn ghost sm" style={{ justifySelf: "start" }} onClick={() => setShowArchived(!showArchived)}>{showArchived ? "Hide" : "Show"} archived ({rows.filter((c) => c.archived).length})</button>
        {showArchived && <section className="panel list">{rows.filter((c) => c.archived).map((c) => <button key={c.id} className="sess-row" onClick={() => setOpen(c.id)}><div><div className="name">{c.name}</div><div className="dim small">Archived</div></div></button>)}</section>}
      </div>}
    </div>
  );
}

/** Programs sent to this client that they have not started. What the tabs below show is their current program until they do. */
function PendingProgram({ client, reload }: { client: ClientView; reload: () => Promise<void> }) {
  const say = useStore((s) => s.say);
  const [busy, setBusy] = useState("");
  const pending = client.assignments.filter((a) => a.state === "sent");
  if (!pending.length) return null;
  const start = async (a: { id: string; name: string }) => {
    if (!confirm(`Start ${a.name} for ${client.name}? It becomes their current program now. Their logged sessions stay.`)) return;
    setBusy(a.id);
    try {
      const r = await api<{ applied: boolean }>("/api/coach/assignments/start", { id: a.id, today: isoDate(new Date()) });
      say(r.applied ? `${a.name} is now ${client.name}'s program` : `${a.name} will start for ${client.name} when they open the app`);
      await reload();
    } catch (e) { say((e as Error).message); } finally { setBusy(""); }
  };
  const remove = async (a: { id: string; name: string }) => {
    if (!confirm(`Remove ${a.name} from ${client.name}? They have not started it, so it disappears from their app.`)) return;
    setBusy(a.id);
    try { await api("/api/coach/assignments/remove", { id: a.id }); say(`${a.name} removed`); await reload(); } catch (e) { say((e as Error).message); } finally { setBusy(""); }
  };
  return (
    <section className="panel stack" style={{ padding: 10, borderColor: "var(--yel)" }} aria-label="Program not started">
      {pending.map((a) => (
        <div key={a.id} className="stack" style={{ gap: 6 }}>
          <div><b>{client.name} has not started {a.name}.</b> <span className="faint small">Sent {ago(a.created)}.</span></div>
          <p className="dim small">What you see below is their current program. {a.auto ? "It starts by itself the next time they open the app." : "They start it with the button on their Train screen, or you can start it for them."}</p>
          <div className="row" style={{ gap: 8, justifySelf: "start" }}>
            {a.auto ? <span className="pill acc">Starts when they open the app</span> : <button className="btn sm primary" disabled={busy === a.id} onClick={() => void start(a)}>Start for {client.name}</button>}
            <button className="btn sm ghost" disabled={busy === a.id} onClick={() => void remove(a)}>Remove</button>
          </div>
        </div>
      ))}
    </section>
  );
}

function ClientDetail({ id, archived, onBack }: { id: string; archived: boolean; onBack: () => void }) {
  const say = useStore((s) => s.say);
  const { client, set } = useViewing();
  const [tab, setTabState] = useState<ClientTab>(() => { try { const t = sessionStorage.getItem(TAB_KEY) as ClientTab | null; return t && CLIENT_TABS.includes(t) ? t : "log"; } catch { return "log"; } });
  const setTab = (t: ClientTab) => { setTabState(t); try { sessionStorage.setItem(TAB_KEY, t); } catch { /* storage blocked */ } };
  const [sheetMeso, setSheetMeso] = useState("");
  const backRef = useRef(onBack); backRef.current = onBack;
  const load = useCallback(async () => {
    try {
      const r = await api<{ client: { id: string; name: string; email: string }; data: ClientView["data"]; comments: ClientView["comments"]; assignments: ClientView["assignments"]; forms: ClientView["forms"]; notes: ClientView["notes"]; reminders: ClientView["reminders"]; calendar: ClientView["calendar"] }>(`/api/coach/clients/${id}/data`);
      set({ ...r.client, data: r.data, comments: r.comments, assignments: r.assignments, forms: r.forms ?? [], notes: r.notes ?? [], reminders: r.reminders ?? [], calendar: r.calendar ?? { url: null, events: [] } });
    } catch (e) { say((e as Error).message); backRef.current(); }
  }, [id, set, say]);
  useEffect(() => { void load(); return () => set(null); }, [load, set]);
  // live: the client's own room tells this screen the moment they log a set or reply
  const loadRef = useRef(load); loadRef.current = load;
  useEffect(() => watch(() => void loadRef.current(), id), [id]);
  if (!client || client.id !== id) return <div className="empty">Loading</div>;
  const mesos = ((client.data.mesos ?? []) as (Meso & { __id: string })[]);
  const active = (client.data.settings?.[0] as { activeMeso?: string } | undefined)?.activeMeso;
  const mesoId = sheetMeso || active || mesos[0]?.id || "";
  return (
    <div className="stack-lg">
      <div className="page-head"><div className="row" style={{ gap: 8 }}><button className="btn ghost icon" aria-label="Back to clients" onClick={onBack}><ArrowLeft /></button><div><h1>{client.name}</h1><p className="sub">{client.email}</p></div></div>
        <button className="btn sm" onClick={() => void load()}>Refresh</button></div>
      <Seg full value={tab} onChange={setTab} label="Client view" options={[{ v: "log", label: "Log" }, { v: "progress", label: "Progress" }, { v: "sheet", label: "Sheet" }, { v: "program", label: "Program" }, { v: "form", label: "Form" }, { v: "reminders", label: "Reminders" }, { v: "notes", label: "Notes" }, { v: "profile", label: "Profile" }, { v: "assign", label: "Assign" }]} />
      {(tab === "sheet" || tab === "program") && <PendingProgram client={client} reload={load} />}
      {tab === "log" && <ClientLog client={client} reload={load} />}
      {tab === "progress" && <Progress />}
      {tab === "sheet" && <div className="stack">
        {mesos.length > 1 && <Seg value={mesoId} onChange={setSheetMeso} label="Mesocycle" options={mesos.map((m) => ({ v: m.id, label: mesoLabel(m.name) }))} />}
        {mesoId ? <LogSheet mesoId={mesoId} /> : <p className="dim">This client has no program yet.</p>}</div>}
      {tab === "program" && <ClientProgram client={client} reload={load} />}
      {tab === "form" && <FormReviews client={client} reload={load} />}
      {tab === "reminders" && <ClientReminders client={client} reload={load} />}
      {tab === "notes" && <ClientNotes client={client} reload={load} />}
      {tab === "profile" && <ClientProfile client={client} archived={archived} onBack={onBack} />}
      {tab === "assign" && <Assign client={client} reload={load} />}
    </div>
  );
}

/** One editable set row: the inputs hold text until the coach saves. */
type EdSet = { weight: string; reps: string; warm?: boolean };
type EdEx = { letter: string; exercise: string; sets: EdSet[] };

/** Corrects or backfills the sets of one finished session. The client's app picks the change up on its next sync. */
function LogEditor({ client, session, onClose, reload }: { client: ClientView; session: Session; onClose: () => void; reload: () => Promise<void> }) {
  const say = useStore((s) => s.say);
  const [date, setDate] = useState(session.date ?? "");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [rows, setRows] = useState<EdEx[]>(() => session.exercises.filter((e) => e.sets.length > 0).map((e) => ({ letter: e.letter, exercise: e.exercise, sets: e.sets.map((x) => ({ weight: x.weight == null ? "" : String(x.weight), reps: x.reps == null ? "" : String(x.reps), ...(x.warm ? { warm: true } : {}) })) })));
  const cell = (i: number, j: number, k: "weight" | "reps", v: string) => setRows((rs) => rs.map((r, a) => (a !== i ? r : { ...r, sets: r.sets.map((x, b) => (b !== j ? x : { ...x, [k]: v })) })));
  const addSet = (i: number) => setRows((rs) => rs.map((r, a) => (a !== i ? r : { ...r, sets: [...r.sets, { ...(r.sets[r.sets.length - 1] ?? { weight: "", reps: "" }), warm: undefined }] })));
  const warmSet = (i: number, j: number) => setRows((rs) => rs.map((r, a) => {
    if (a !== i) return r;
    const sets = r.sets.map((x, b) => (b !== j ? x : { ...x, warm: !x.warm || undefined }));
    return { ...r, sets: [...sets.filter((x) => x.warm), ...sets.filter((x) => !x.warm)] };
  }));
  const dropSet = (i: number, j: number) => setRows((rs) => rs.map((r, a) => (a !== i ? r : { ...r, sets: r.sets.filter((_, b) => b !== j) })));
  const num = (v: string) => (v.trim() === "" ? null : Number(v.replace(",", ".")));
  const save = async () => {
    if (rows.some((r) => r.sets.some((x) => [x.weight, x.reps].some((v) => v.trim() !== "" && !Number.isFinite(num(v)))))) { say("Weights and reps must be numbers."); return; }
    setBusy(true);
    try {
      await api(`/api/coach/clients/${client.id}/log`, { note, sessions: [{ id: session.id, meso: session.meso, week: session.week, name: session.name, date: date || null, exercises: rows.map((r) => ({ letter: r.letter, exercise: r.exercise, sets: r.sets.map((x) => ({ weight: num(x.weight), reps: num(x.reps), ...(x.warm ? { warm: true } : {}) })) })) }] });
      say("Log saved");
      await reload();
      onClose();
    } catch (e) { say((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <Sheet title={`Edit ${session.name}`} onClose={onClose}>
      <div className="stack">
        <label className="field"><span>Date</span><input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
        {rows.map((r, i) => (
          <div key={r.letter + r.exercise} className="stack" style={{ gap: 6 }}>
            <b>{r.letter} {r.exercise}</b>
            {r.sets.map((x, j) => (
              <div key={j} className="row" style={{ gap: 8, flexWrap: "nowrap" }}>
                <span className="faint small" style={{ minWidth: 44 }}>{x.warm ? "Warm-up" : `Set ${r.sets.slice(0, j + 1).filter((q) => !q.warm).length}`}</span>
                <input className="input" inputMode="decimal" aria-label={`${r.exercise} ${x.warm ? "warm-up" : "set"} ${j + 1} weight`} placeholder="kg" value={x.weight} onChange={(e) => cell(i, j, "weight", e.target.value)} />
                <input className="input" inputMode="numeric" aria-label={`${r.exercise} ${x.warm ? "warm-up" : "set"} ${j + 1} reps`} placeholder="reps" value={x.reps} onChange={(e) => cell(i, j, "reps", e.target.value)} />
                <button className="btn sm ghost" aria-pressed={!!x.warm} aria-label={`Set ${j + 1} of ${r.exercise} is a warm-up`} title="Warm-up: not counted as training" onClick={() => warmSet(i, j)}>W</button>
                <button className="btn sm ghost" aria-label={`Remove set ${j + 1} of ${r.exercise}`} onClick={() => dropSet(i, j)}>Remove</button>
              </div>
            ))}
            <button className="btn sm" style={{ justifySelf: "start" }} onClick={() => addSet(i)}>Add set</button>
          </div>
        ))}
        <label className="field"><span>Note for the client (optional)</span><input className="input" value={note} onChange={(e) => setNote(e.target.value)} /></label>
        <div className="row" style={{ gap: 8 }}>
          <button className="btn" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={busy} onClick={() => void save()}>Save log</button>
        </div>
      </div>
    </Sheet>
  );
}

/** `readOnly` is the shared view: no feedback boxes, no import, no editing. */
export function ClientLog({ client, reload, readOnly = false }: { client: ClientView; reload: () => Promise<void>; readOnly?: boolean }) {
  const say = useStore((s) => s.say);
  const sessions = sortSessions(((client.data.sessions ?? []) as Session[]).filter((s) => s.status === "done")).reverse().slice(0, 30);
  const [now, setNow] = useState(Date.now());
  // the client's own library names their variations: low bar, Smith machine
  const lib = ((client.data.kv ?? []).find((r) => r.__id === "library")?.value ?? {}) as Record<string, import("../types").ExerciseDef>;
  const vtag = (e: { exercise: string; variant?: string }) => { const t = e.variant ? variantTag(lib[e.exercise], e.variant) : ""; return t ? <span className="vtag">{t}</span> : null; };
  const live = ((client.data.sessions ?? []) as Session[]).filter((s) => s.status === "active" && s.started && now - s.started < LIVE_MAX_MS).sort((a, b) => (b.started ?? 0) - (a.started ?? 0));
  useEffect(() => { if (!live.length) return; const t = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(t); }, [live.length]);
  const fb = (client.data.feedback ?? []) as { sessionId: string; muscle: string; pump: number; workload: number; soreness: number | null }[];
  const [text, setText] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState<Session | null>(null);
  const importFile = useRef<HTMLInputElement>(null);
  /** Adds finished sessions from a file. They are matched to the client's block with the same name; the client gets no message per session. */
  const importLog = async (f: File) => {
    try {
      const d = parseLogFile(await f.text());
      const block = ((client.data.mesos ?? []) as Meso[]).find((m) => m.name === d.meso);
      if (!block) { say(`${client.name} has no program called "${d.meso}". Assign it and have the client start it first.`); return; }
      let saved = 0;
      for (let i = 0; i < d.sessions.length; i += 60) {
        const r = await api<{ saved: number }>(`/api/coach/clients/${client.id}/log`, { quiet: true, sessions: d.sessions.slice(i, i + 60).map((s) => ({ ...s, meso: block.id })) });
        saved += r.saved;
      }
      say(`${saved} sessions imported`);
      await reload();
    } catch (e) { say((e as Error).message); }
  };
  const send = async (sessionId: string | null) => {
    const key = sessionId ?? "";
    try { await api("/api/coach/comment", { clientId: client.id, sessionId, body: text[key] }); setText({ ...text, [key]: "" }); say("Feedback sent"); await reload(); } catch (e) { say((e as Error).message); }
  };
  const del = async (cid: string) => { try { await api("/api/coach/comment", { id: cid }, "DELETE"); await reload(); } catch (e) { say((e as Error).message); } };
  const box = (sid: string | null) => readOnly ? null : (
    <div className="row" style={{ gap: 8, flexWrap: "nowrap" }}>
      <input className="input" placeholder={sid ? "Feedback on this session" : "Message to the client"} aria-label="Feedback" value={text[sid ?? ""] ?? ""} onChange={(e) => setText({ ...text, [sid ?? ""]: e.target.value })} />
      <button className="btn sm primary" disabled={!(text[sid ?? ""] ?? "").trim()} onClick={() => void send(sid)}>Send</button>
    </div>
  );
  const general = client.comments.filter((c) => !c.sessionId);
  const mins = (from: number) => { const m = Math.max(0, Math.floor((now - from) / 60000)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };
  return (
    <div className="stack-lg">
      {live.map((s) => {
        const ex = s.exercises.filter((e) => !e.skipped), total = ex.reduce((a, e) => a + working(e.sets).length, 0), done = ex.reduce((a, e) => a + working(e.sets).filter((x) => x.done).length, 0);
        const cur = ex.find((e) => working(e.sets).some((x) => !x.done)), curSet = cur ? working(cur.sets).findIndex((x) => !x.done) : -1;
        return (
          <section key={s.id} className="panel stack" style={{ padding: 16 }} aria-label={`${s.name}, in progress`}>
            <div className="row between wrap"><h3>{s.name}</h3><span className="row" style={{ gap: 8 }}><span className="pill acc">Live</span><span className="pill">W{s.week}, {mins(s.started!)}</span></span></div>
            {s.kind === "timed"
              ? <p className="dim small">{(s.blocks ?? []).filter((b) => b.result).length} of {(s.blocks ?? []).length} blocks done</p>
              : <>
                <div className="dim small">{done} of {total} sets done{cur ? `. Now: ${cur.exercise}, set ${curSet + 1} of ${working(cur.sets).length}` : ". Every set is ticked"}</div>
                <div className="vol-track" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} aria-label="Sets done" style={{ height: 6, borderRadius: 3, background: "var(--s3)", overflow: "hidden" }}><div style={{ width: `${total ? (done / total) * 100 : 0}%`, height: "100%", background: "var(--accent)", transition: "width .3s" }} /></div>
                <table className="t"><tbody>{s.exercises.map((e) => (
                  <tr key={e.letter + e.exercise}>
                    <td>{e.exercise}{vtag(e)}{e.uni ? <span className="faint xs"> one side at a time</span> : null}{e.note && <div className="faint xs">{e.note}</div>}</td>
                    <td className="num">{e.skipped ? <span className="faint">Skipped</span> : <>{setsLine(e.sets) || <span className="faint">-</span>} <span className="faint xs">{working(e.sets).filter((x) => x.done).length}/{working(e.sets).length}</span></>}</td>
                  </tr>
                ))}</tbody></table>
              </>}
            {client.comments.filter((c) => c.sessionId === s.id).slice().reverse().map((c) => <div key={c.id} className={`msg ${c.fromClient ? "theirs" : "mine"}`}><div className="faint xs">{c.fromClient ? client.name : "You"}</div><div>{c.body}</div></div>)}
            {box(s.id)}
          </section>
        );
      })}
      {!readOnly && <section className="panel stack" style={{ padding: 10 }}>
        <h3>General feedback</h3>
        {box(null)}
        {general.slice(0, 8).map((c) => <div key={c.id} className={`msg ${c.fromClient ? "theirs" : "mine"}`}><div className="row between" style={{ gap: 8 }}><div className="faint xs">{c.fromClient ? client.name : "You"}, {new Date(c.created).toLocaleDateString("en-GB")}</div>{!c.fromClient && <button className="linkbtn" onClick={() => void del(c.id)}>Delete</button>}</div>{c.body}</div>)}
      </section>}
      {!readOnly && <div className="row" style={{ gap: 8 }}>
        <button className="btn sm" onClick={() => importFile.current?.click()}>Import logged sessions</button>
        <input ref={importFile} type="file" accept="application/json" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void importLog(f); }} />
      </div>}
      {!readOnly && editing && <LogEditor client={client} session={editing} onClose={() => setEditing(null)} reload={reload} />}
      {sessions.length === 0 && <p className="dim">{readOnly ? "Nothing logged yet." : "This client has not logged a session yet."}</p>}
      {sessions.map((s) => (
        <section key={s.id} className="panel stack" style={{ padding: 16 }}>
          <div className="row between wrap"><h3>{s.name}</h3><span className="pill">M{s.meso.slice(1)} W{s.week}{s.date ? `, ${s.date}` : ""}</span></div>
          {!readOnly && s.kind !== "timed" && <button className="btn sm" style={{ justifySelf: "start" }} onClick={() => setEditing(s)}>Edit sets</button>}
          {s.kind === "timed" && s.blocks && <table className="t"><tbody>{s.blocks.map((b) => <tr key={b.id}><td>{b.name}</td><td className="num">{b.result ? resultLine(b.result): "not done"}</td></tr>)}</tbody></table>}
          <table className="t"><tbody>{s.exercises.filter((e) => workedSets(e).length).map((e) => <tr key={e.letter + e.exercise}><td>{e.exercise}{vtag(e)}{e.note && <div className="faint xs">{e.note}</div>}</td><td className="num">{setsText(e)}</td></tr>)}</tbody></table>
          {fb.filter((f) => f.sessionId === s.id).length > 0 && <div className="row wrap" style={{ gap: 8 }}>{fb.filter((f) => f.sessionId === s.id).map((f) => <span key={f.muscle} className="pill">{f.muscle}: pump {pumpLabels[f.pump]?.toLowerCase()}{f.soreness != null ? `, soreness ${f.soreness}` : ""}</span>)}</div>}
          {client.comments.filter((c) => c.sessionId === s.id).slice().reverse().map((c) => <div key={c.id} className={`msg ${c.fromClient ? "theirs" : "mine"}`}><div className="row between" style={{ gap: 8 }}><div className="faint xs">{c.fromClient ? client.name : "You"}, {new Date(c.created).toLocaleDateString("en-GB")}</div>{!c.fromClient && <button className="linkbtn" onClick={() => void del(c.id)}>Delete</button>}</div>{c.body}</div>)}
          {box(s.id)}
        </section>
      ))}
    </div>
  );
}

function Assign({ client, reload }: { client: ClientView; reload: () => Promise<void> }) {
  const { mesos, split, say } = useStore();
  const [mode, setMode] = useState<"mine" | "build" | "file">("mine");
  const [file, setFile] = useState<{ name: string; meso: Omit<Meso, "id">; muscles: Record<string, string> } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [pick, setPick] = useState(mesos[0]?.id ?? "");
  /** programs of the coach's other clients, offered next to the coach's own */
  const [others, setOthers] = useState<{ clientId: string; clientName: string; id: string; name: string; weeks: number }[]>([]);
  useEffect(() => { let on = true; api<{ programs: typeof others }>("/api/coach/programs").then((r) => { if (!on) return; const list = r.programs.filter((p) => p.clientId !== client.id); setOthers(list); setPick((cur) => cur || (list[0] ? `c:${list[0].clientId}:${list[0].id}` : "")); }).catch(() => {}); return () => { on = false; }; }, [client.id]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const send = async (name: string, payload: unknown) => {
    setBusy(true);
    try { await api("/api/coach/assign", { clientId: client.id, name, payload, note }); say(`${name} sent to ${client.name}`); setNote(""); await reload(); } catch (e) { say((e as Error).message); } finally { setBusy(false); }
  };
  const unsend = async (a: { id: string; name: string }) => {
    if (!confirm(`Remove ${a.name} from ${client.name}? They have not started it, so it disappears from their app.`)) return;
    setBusy(true);
    try { await api("/api/coach/assignments/remove", { id: a.id }); say(`${a.name} removed`); await reload(); } catch (e) { say((e as Error).message); } finally { setBusy(false); }
  };
  const m = mesos.find((x) => x.id === pick);
  const other = pick.startsWith("c:") ? others.find((p) => `c:${p.clientId}:${p.id}` === pick) : undefined;
  /** copies another client's program: its plan, its exercise muscles, and its weekly layout when it was their active one */
  const sendOther = async (o: NonNullable<typeof other>) => {
    setBusy(true);
    try {
      const r = await api<{ meso: Meso; split: unknown; library: Record<string, string> }>(`/api/coach/clients/${o.clientId}/programs/${encodeURIComponent(o.id)}`);
      const split = Array.isArray(r.split) && r.split.length ? r.split : evenSplit(r.meso.weeks[0]?.sessions.map((s) => s.name) ?? []);
      await api("/api/coach/assign", { clientId: client.id, name: r.meso.name, payload: { meso: r.meso, split, mode: "feedback", effort: "rir", library: r.library }, note });
      say(`${r.meso.name} sent to ${client.name}`); setNote(""); await reload();
    } catch (e) { say((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <div className="stack-lg">
      {client.assignments.length > 0 && <section className="panel stack" style={{ padding: 10 }}><h3>Assigned so far</h3>
        {client.assignments.map((a) => <div key={a.id} className="row between"><span>{a.name}</span><span className="row" style={{ gap: 8 }}><span className={`pill ${a.state === "accepted" ? "ok" : ""}`}>{a.state === "accepted" ? "Started" : a.auto ? "Starting" : "Waiting"}</span>
          {a.state === "sent" && <button className="btn sm ghost" disabled={busy} onClick={() => void unsend(a)}>Remove</button>}</span></div>)}</section>}
      <label className="field"><span>Note for the client (optional)</span><input className="input" value={note} onChange={(e) => setNote(e.target.value)} /></label>
      <Seg full value={mode} onChange={setMode} label="Source" options={[{ v: "mine", label: "One of my programs" }, { v: "build", label: "Build a new one" }, { v: "file", label: "From a file" }]} />
      {mode === "file" ? (
        <div className="stack">
          <button className="btn" style={{ justifySelf: "start" }} onClick={() => fileInput.current?.click()}>Choose program file</button>
          <input ref={fileInput} type="file" accept="application/json" hidden onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; try { const p = parseProgramFile(await f.text()); setFile({ name: f.name, ...p }); } catch (err) { say((err as Error).message); } }} />
          {file && <>
            <p className="small"><b>{file.meso.name}</b> from {file.name}: {file.meso.weeks.length} weeks, {file.meso.weeks[0]?.sessions.reduce((n, s) => n + s.items.length, 0)} exercises in week 1.</p>
            <button className="btn primary" style={{ justifySelf: "start" }} disabled={busy} onClick={() => void send(file.meso.name, { meso: file.meso, split: evenSplit(file.meso.weeks[0].sessions.map((s) => s.name)), mode: "feedback", effort: "rir", library: file.muscles })}>Send to {client.name}</button></>}
        </div>
      ) : mode === "mine" ? (
        <div className="stack">
          {mesos.length === 0 && others.length === 0 ? <p className="dim">You have no programs yet. Build a new one.</p> : <>
            <select className="input" aria-label="Program" value={pick} onChange={(e) => setPick(e.target.value)}>
              {mesos.length > 0 && <optgroup label="My programs">{mesos.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</optgroup>}
              {[...new Set(others.map((p) => p.clientName))].map((cn) => <optgroup key={cn} label={`${cn}'s programs`}>{others.filter((p) => p.clientName === cn).map((p) => <option key={`${p.clientId}:${p.id}`} value={`c:${p.clientId}:${p.id}`}>{p.name}, {p.weeks} {p.weeks === 1 ? "week" : "weeks"}</option>)}</optgroup>)}
            </select>
            {other && <p className="faint xs">A copy of {other.clientName}'s program goes to {client.name}. {other.clientName}'s logs and notes are not shared.</p>}
            <button className="btn primary" style={{ justifySelf: "start" }} disabled={(!m && !other) || busy} onClick={() => { if (other) { void sendOther(other); return; } if (!m) return; const { athleteId: _a, ...meso } = m as Meso & { athleteId: string }; void send(meso.name, { meso, split: m!.id === useStore.getState().settings.activeMeso && split.length ? split : evenSplit(meso.weeks[0]?.sessions.map((s) => s.name) ?? []), mode: "feedback", effort: "rir" }); }}>Send to {client.name}</button></>}
        </div>
      ) : (
        <ProgramBuilder draftKey={`client-${client.id}`} saveLabel={`Send to ${client.name}`} onSave={(g) => { const out = g("assigned"); return send(out.meso.name, out); }} />
      )}
    </div>
  );
}

/** Intake answers, the client's account actions and a password reset link for when they are locked out. */
function ClientProfile({ client, archived, onBack }: { client: ClientView; archived: boolean; onBack: () => void }) {
  const say = useStore((s) => s.say);
  const [link, setLink] = useState("");
  const intake = ((client.data.kv ?? []).find((r) => r.__id === "intake")?.value ?? null) as Intake | null;
  const rows: [string, string | undefined][] = [["Goal", intake?.goal], ["Experience", intake?.experience && EXPERIENCE.includes(intake.experience) ? intake.experience : intake?.experience], ["Days a week", intake?.days], ["Injuries or limits", intake?.injuries], ["Notes", intake?.notes]];
  const act = (path: string, body: unknown, msg: string, then?: () => void) => api(path, body).then(() => { say(msg); then?.(); }).catch((e) => say(e.message));
  return (
    <div className="stack-lg">
      <section className="panel stack" style={{ padding: 10 }}>
        <h3>Profile</h3>
        {intake && rows.some(([, v]) => v) ? <dl className="kv">{rows.filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl> : <p className="dim small">{client.name} has not filled in a profile yet. They can do it under More.</p>}
      </section>
      <section className="panel stack" style={{ padding: 10 }}>
        <h3>Account</h3>
        <p className="dim small">Locked out? Create a reset link and send it to {client.name} yourself. It works once, for 24 hours.</p>
        <div className="row wrap"><button className="btn" onClick={() => void api<{ link: string }>(`/api/coach/clients/${client.id}/reset-link`, {}).then((r) => { setLink(r.link); void navigator.clipboard?.writeText(r.link); say("Reset link copied"); }).catch((e) => say(e.message))}>Create reset link</button></div>
        {link && <input className="input num" readOnly value={link} aria-label="Reset link" onFocus={(e) => e.target.select()} />}
        <div className="row wrap">
          <button className="btn" onClick={() => void act(`/api/coach/clients/${client.id}/archive`, { archived: archived ? false : true }, archived ? `${client.name} restored` : `${client.name} archived`, onBack)}>{archived ? "Restore client" : "Archive client"}</button>
          <button className="btn danger" onClick={() => confirm(`Remove ${client.name}? You lose access to their log. They keep their account and data.`) && void act(`/api/coach/clients/${client.id}/remove`, {}, `${client.name} removed`, onBack)}>Remove client</button>
        </div>
        <p className="faint xs">Archive hides a client from your list and keeps the link. Remove ends your access.</p>
      </section>
    </div>
  );
}

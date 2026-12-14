import { useCallback, useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { api } from "../api";
import { useStore } from "../store";
import { useViewing, type ClientView } from "../lib/view";
import { mesoLabel } from "../lib/selectors";
import type { Meso } from "../types";
import { Seg } from "./common";
import { ClientLog } from "./Coach";
import { LogSheet } from "./LogSheet";
import { Progress } from "./Progress";

const day = (t: number) => new Date(t).toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" });
interface Given { viewerId: string; name: string; email: string; created: number; lastViewed: number | null }
interface Received { ownerId: string; name: string; created: number }

/** The owner's side: pick one person who may read her log, see when they last did, stop it. */
export function ShareMine() {
  const say = useStore((s) => s.say);
  const [given, setGiven] = useState<Given[]>([]);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => api<{ given: Given[] }>("/api/shares").then((r) => setGiven(r.given)).catch(() => {}), []);
  useEffect(() => { void load(); }, [load]);
  const share = async () => {
    setBusy(true);
    try { const r = await api<{ message: string }>("/api/share", { email }); setEmail(""); say(r.message); await load(); } catch (e) { say((e as Error).message); } finally { setBusy(false); }
  };
  const stop = async (g: Given) => {
    if (!confirm(`Stop sharing with ${g.name}? They can no longer see your data.`)) return;
    try { await api("/api/share", { viewerId: g.viewerId }, "DELETE"); await load(); } catch (e) { say((e as Error).message); }
  };
  return (
    <section className="panel stack" style={{ padding: 10 }}>
      <h3>Share my data (read-only)</h3>
      <p className="dim small">The person you add can see your training log, progress, body measurements and pain notes, but cannot change anything. You can stop it at any time.</p>
      <form className="row" style={{ flexWrap: "nowrap" }} onSubmit={(e) => { e.preventDefault(); if (email.trim()) void share(); }}>
        <input className="input" style={{ flex: 1 }} type="email" autoComplete="off" autoCapitalize="none" placeholder="Their email address" aria-label="Email address of the person to share with" maxLength={200} value={email} onChange={(e) => setEmail(e.target.value)} />
        <button className="btn primary" type="submit" disabled={busy || !email.trim()}>Share</button>
      </form>
      {given.map((g) => (
        <div key={g.viewerId} className="item">
          <div><b>{g.name}</b><div className="dim small">{g.email}</div><div className="faint xs">Since {day(g.created)}. {g.lastViewed ? `Last viewed ${day(g.lastViewed)}` : "Not viewed yet"}</div></div>
          <button className="btn sm" style={{ minHeight: 44 }} onClick={() => void stop(g)}>Stop sharing</button>
        </div>
      ))}
    </section>
  );
}

/** The viewer's side: the accounts that shared with me. Renders nothing when there are none. */
export function SharedWithMe() {
  const [list, setList] = useState<Received[] | null>(null);
  const [open, setOpen] = useState<Received | null>(null);
  useEffect(() => { api<{ received: Received[] }>("/api/shares").then((r) => setList(r.received)).catch(() => setList([])); }, []);
  if (open) return <SharedDetail owner={open} onBack={() => setOpen(null)} />;
  if (!list?.length) return null;
  return (
    <section className="panel stack" style={{ padding: 10 }}>
      <h3>Shared with me</h3>
      <p className="dim small">People who let you read their training. You cannot change anything.</p>
      {list.map((o) => <button key={o.ownerId} className="item" style={{ minHeight: 44, textAlign: "left" }} onClick={() => setOpen(o)}><div><b>{o.name}</b><div className="faint xs">Since {day(o.created)}</div></div></button>)}
    </section>
  );
}

type Tab = "log" | "progress" | "sheet" | "program";

function SharedDetail({ owner, onBack }: { owner: Received; onBack: () => void }) {
  const say = useStore((s) => s.say);
  const { client, set } = useViewing();
  const [tab, setTab] = useState<Tab>("log");
  const [pick, setPick] = useState("");
  const [week, setWeek] = useState(1);
  const [sess, setSess] = useState("");
  const load = useCallback(async () => {
    try {
      const r = await api<{ owner: { id: string; name: string }; data: ClientView["data"]; activeMeso: string | null }>(`/api/shared/${encodeURIComponent(owner.ownerId)}`);
      // their settings are never sent: the screens use yours, plus which block they follow
      set({ id: r.owner.id, name: r.owner.name, email: "", data: { ...r.data, settings: [{ ...useStore.getState().settings, activeMeso: r.activeMeso ?? undefined }] }, comments: [], assignments: [], forms: [], notes: [], reminders: [], calendar: { url: null, events: [] } });
    } catch (e) { say((e as Error).message); onBack(); }
  }, [owner.ownerId, set, say, onBack]);
  useEffect(() => { void load(); return () => set(null); }, [load, set]);
  if (!client || client.id !== owner.ownerId) return <div className="empty">Loading</div>;
  const mesos = (client.data.mesos ?? []) as Meso[];
  const active = (client.data.settings?.[0] as { activeMeso?: string } | undefined)?.activeMeso;
  const mesoId = pick || (mesos.some((m) => m.id === active) ? active! : mesos[0]?.id ?? "");
  const meso = mesos.find((m) => m.id === mesoId);
  const w = meso?.weeks.find((x) => x.week === week) ?? meso?.weeks[0];
  const cur = w?.sessions.find((s) => s.name === sess) ?? w?.sessions[0];
  return (
    <div className="stack-lg">
      <div className="page-head"><div className="row" style={{ gap: 8 }}><button className="btn ghost icon" aria-label="Back" onClick={onBack}><ArrowLeft /></button><div><h1>{client.name}</h1></div></div>
        <button className="btn sm" onClick={() => void load()}>Refresh</button></div>
      <p className="small" role="status" style={{ margin: 0, padding: "10px 0", borderBottom: "1px solid var(--line)" }}>Read-only view of {client.name}'s data</p>
      <Seg full value={tab} onChange={setTab} label="Shared view" options={[{ v: "log", label: "Log" }, { v: "progress", label: "Progress" }, { v: "sheet", label: "Sheet" }, { v: "program", label: "Program" }]} />
      {tab === "log" && <ClientLog client={client} reload={load} readOnly />}
      {tab === "progress" && <Progress />}
      {(tab === "sheet" || tab === "program") && mesos.length > 1 && <Seg value={mesoId} onChange={(v) => { setPick(v); setWeek(1); setSess(""); }} label="Block" options={mesos.map((m) => ({ v: m.id, label: mesoLabel(m.name) }))} />}
      {tab === "sheet" && (mesoId ? <LogSheet mesoId={mesoId} /> : <p className="dim">No program yet.</p>)}
      {tab === "program" && (!meso || !w || !cur ? <p className="dim">No program yet.</p> : (
        <section className="panel stack" style={{ padding: 10 }}>
          <h3>{meso.name}</h3>
          <div className="row wrap">
            <Seg value={w.week} onChange={(v) => { setWeek(v); setSess(""); }} options={meso.weeks.map((x) => ({ v: x.week, label: `W${x.week}` }))} label="Week" />
            <Seg value={cur.name} onChange={setSess} options={w.sessions.map((s) => ({ v: s.name, label: s.name }))} label="Session" />
          </div>
          <table className="t"><tbody>{cur.items.map((i) => <tr key={i.letter + i.exercise}><td>{i.letter} {i.exercise}</td><td className="num">{i.sets} x {i.repLo ?? ""}{i.repHi != null && i.repHi !== i.repLo ? `-${i.repHi}` : ""}{i.rir != null ? ` @ RIR ${i.rir}` : ""}</td></tr>)}</tbody></table>
        </section>
      ))}
    </div>
  );
}

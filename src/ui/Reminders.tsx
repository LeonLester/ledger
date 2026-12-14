import { useEffect, useState } from "react";
import { ExternalLink } from "lucide-react";
import { useSync } from "../sync";
import { hostOf, openLink } from "../lib/links";
import { isDue } from "../lib/reminders";
import type { FormLink } from "../types";
import { Sheet } from "./common";

const doneKey = (uid: string) => `ledger.remDone.${uid}`;
const readDone = (uid: string): Record<string, number> => { try { return JSON.parse(localStorage.getItem(doneKey(uid)) ?? "{}"); } catch { return {}; } };

/** Reminders from the coach that have come up and that you have not ticked off: a physique update, a nutrition check-in, anything else. */
export function DueReminders() {
  const reminders = useSync((s) => s.reminders), uid = useSync((s) => s.user?.id ?? "");
  const [done, setDone] = useState<Record<string, number>>(() => readDone(uid));
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { setDone(readDone(uid)); }, [uid]);
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 60_000); return () => clearInterval(t); }, []);
  const due = reminders.filter((r) => r.kind !== "form" && isDue(r, done[r.id] ?? 0, now));
  if (!due.length) return null;
  const tick = (id: string) => {
    const next = { ...done, [id]: Date.now() };
    setDone(next);
    try { localStorage.setItem(doneKey(uid), JSON.stringify(next)); } catch { /* storage blocked */ }
  };
  return (
    <section className="panel stack" style={{ padding: 10 }} aria-label="Reminders from your coach">
      {due.map((r) => (
        <div key={r.id} className="stack" style={{ gap: 6 }}>
          <b><span className="kdot amber" aria-hidden="true" />{r.title}</b>
          {r.body && <div className="dim small" style={{ whiteSpace: "pre-line", overflowWrap: "anywhere" }}>{r.body}</div>}
          <div className="row wrap" style={{ gap: 8 }}>
            {r.link && <button className="btn sm" onClick={() => void openLink(r.link!)}><ExternalLink size={16} /> Open {hostOf(r.link)}</button>}
            <button className="btn sm" onClick={() => document.getElementById("coach-inbox")?.scrollIntoView({ behavior: "smooth", block: "center" })}>Message my coach</button>
            <button className="btn sm primary" onClick={() => tick(r.id)}>Done</button>
          </div>
        </div>
      ))}
    </section>
  );
}

const seenKey = "ledger.formSeen";
const wasSeen = (id: string) => { try { return (JSON.parse(localStorage.getItem(seenKey) ?? "[]") as string[]).includes(id); } catch { return false; } };
const markSeen = (id: string) => { try { localStorage.setItem(seenKey, JSON.stringify([...(JSON.parse(localStorage.getItem(seenKey) ?? "[]") as string[]), id].slice(-100))); } catch { /* storage blocked */ } };

/** The coach's form videos for today's exercises, shown once when a session starts, if the coach turned that on. */
export function FormBeforeSession({ sessionId, fresh, exercises, demos }: { sessionId: string; fresh: boolean; exercises: string[]; demos: Record<string, string | undefined> }) {
  const reminders = useSync((s) => s.reminders), forms = useSync((s) => s.forms);
  const rule = reminders.find((r) => r.kind === "form");
  const key = (n: string) => n.trim().toLowerCase();
  const rows = exercises.map((name) => ({ name, demo: demos[name], reviews: forms.filter((f: FormLink) => key(f.exercise) === key(name)) })).filter((x) => x.demo || x.reviews.length);
  const [open, setOpen] = useState(false);
  useEffect(() => { if (rule && fresh && rows.length && !wasSeen(sessionId)) { markSeen(sessionId); setOpen(true); } /* eslint-disable-next-line */ }, [sessionId, !!rule, fresh, rows.length]);
  if (!open) return null;
  return (
    <Sheet title="Before you start" onClose={() => setOpen(false)}>
      <div className="stack">
        {rule?.body && <p className="dim small" style={{ whiteSpace: "pre-line" }}>{rule.body}</p>}
        {rows.map((x) => (
          <div key={x.name} className="stack" style={{ gap: 4 }}>
            <b>{x.name}</b>
            {x.demo && <button className="btn sm" style={{ justifySelf: "start" }} onClick={() => void openLink(x.demo!)}><ExternalLink size={16} /> Demo on {hostOf(x.demo)}</button>}
            {x.reviews.map((f) => <button key={f.id} className="btn sm" style={{ justifySelf: "start", textAlign: "left" }} onClick={() => void openLink(f.url)}><ExternalLink size={16} /> {f.title || `Review on ${hostOf(f.url)}`}{f.note ? `: ${f.note}` : ""}</button>)}
          </div>
        ))}
        <button className="btn primary" onClick={() => setOpen(false)}>Start my session</button>
      </div>
    </Sheet>
  );
}

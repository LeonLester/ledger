import { NOTE_SECTIONS, type ClientNote } from "./notes";
import type { FormLink, Meso, Session } from "../types";

/** What the exporter needs from one client: the same shape the coach's client screen already holds. */
export interface VaultClient { name: string; email: string; data: Record<string, any[]>; forms: FormLink[]; notes: ClientNote[] }
export interface VaultFile { path: string; content: string }

const day = (t: number) => new Date(t).toISOString().slice(0, 10);
const q = (v: unknown) => JSON.stringify(String(v ?? ""));
const cell = (v: string) => v.replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
/** File names Obsidian and every filesystem accept. */
export const safeName = (s: string) => (s.replace(/[\\/:*?"<>|#^[\]]/g, " ").replace(/\s+/g, " ").trim() || "Client").slice(0, 80);
/** A heading line inside a note must not be able to start a new section of the note. */
const body = (s: string) => s.trim().replace(/^(#{1,6})\s/gm, "\\$1 ");
const unbody = (s: string) => s.replace(/^\\(#{1,6}) /gm, "$1 ");
/** Text compared across the two copies: trailing spaces and line endings do not count as an edit. */
export const norm = (s: string) => s.replace(/\r\n/g, "\n").replace(/[ \t]+$/gm, "").trim();

interface Intake { goal?: string; experience?: string; days?: string; injuries?: string; notes?: string }

/** One client as an Obsidian note: properties at the top, then the profile, every private section, the dated log, form reviews and recent training. */
export function clientMarkdown(c: VaultClient, now = Date.now()): string {
  const intake = ((c.data.kv ?? []).find((r) => r.__id === "intake")?.value ?? null) as Intake | null;
  const sessions = ((c.data.sessions ?? []) as Session[]).filter((s) => s.status === "done").sort((a, b) => (b.finished ?? 0) - (a.finished ?? 0) || String(b.date ?? "").localeCompare(String(a.date ?? "")));
  const mesos = (c.data.mesos ?? []) as Meso[];
  const activeId = (c.data.settings?.[0] as { activeMeso?: string } | undefined)?.activeMeso;
  const program = mesos.find((m) => m.id === activeId)?.name ?? mesos[0]?.name ?? "";
  const sec = (key: string) => c.notes.find((n) => n.section === key)?.body ?? "";
  const lastEdit = Math.max(0, ...c.notes.map((n) => n.updated));
  const L: string[] = [];
  L.push("---", "type: client", `name: ${q(c.name)}`, `email: ${q(c.email)}`);
  if (intake?.goal) L.push(`goal: ${q(intake.goal)}`);
  if (intake?.experience) L.push(`experience: ${q(intake.experience)}`);
  if (intake?.days) L.push(`days_per_week: ${q(intake.days)}`);
  if (program) L.push(`program: ${q(program)}`);
  L.push(`sessions_logged: ${sessions.length}`);
  if (sessions[0]?.date) L.push(`last_session: ${sessions[0].date}`);
  if (lastEdit) L.push(`notes_updated: ${day(lastEdit)}`);
  L.push(`exported: ${day(now)}`, "tags: [client]", "---", "");
  L.push(`# ${c.name}`, "", "%% Ledger keeps this note in step. Edit the sections and the Log. Profile, Form reviews and Recent training are rewritten from Ledger. %%", "");

  L.push("## Profile", "");
  const prof: [string, string | undefined][] = [["Goal", intake?.goal], ["Experience", intake?.experience], ["Days a week", intake?.days], ["Injuries or limits (their words)", intake?.injuries], ["Their notes", intake?.notes]];
  const shown = prof.filter(([, v]) => v);
  if (shown.length) for (const [k, v] of shown) L.push(`- **${k}:** ${cell(v!)}`); else L.push("_The client has not filled in a profile._");
  L.push("");

  for (const s of NOTE_SECTIONS) { const t = sec(s.key); L.push(`## ${s.label}`, "", t ? body(t) : "_Nothing yet._", ""); }

  const log = c.notes.filter((n) => n.section === "log").sort((a, b) => b.created - a.created);
  L.push("## Log", "");
  if (log.length) for (const n of log) L.push(`### ${day(n.created)} <!--id:${n.id}-->`, "", body(n.body), ""); else L.push("_No entries yet._", "");

  L.push("## Form reviews", "");
  if (c.forms.length) {
    L.push("| Exercise | Video | Date | Note |", "| --- | --- | --- | --- |");
    for (const f of [...c.forms].sort((a, b) => a.exercise.localeCompare(b.exercise) || b.created - a.created)) L.push(`| ${cell(f.exercise)} | [${cell(f.title || f.url)}](${f.url.replace(/\)/g, "%29")}) | ${day(f.created)} | ${cell(f.note ?? "")} |`);
  } else L.push("_No links yet._");
  L.push("");

  L.push("## Recent training", "");
  if (sessions.length) for (const s of sessions.slice(0, 10)) L.push(`- ${s.date ?? "undated"}: ${cell(s.name)}, week ${s.week}`); else L.push("_No sessions logged yet._");
  L.push("");
  return L.join("\n");
}

/** The index note: a link to every client note. */
export const indexNote = (names: string[], now = Date.now()) => ["---", "type: index", `exported: ${day(now)}`, "---", "", "# Clients", "", "%% Written by Ledger. The next sync rewrites this file. %%", "", ...[...names].sort((a, b) => a.localeCompare(b)).map((n) => `- [[${n}]]`), ""].join("\n");

/** The whole vault: one note per client under Clients, and an index note that links to all of them. File names are unique even when two clients share a name. */
export function vaultFiles(clients: VaultClient[], now = Date.now()): VaultFile[] {
  const used = new Set<string>();
  const files: VaultFile[] = [];
  const index: string[] = [];
  for (const c of [...clients].sort((a, b) => a.name.localeCompare(b.name))) {
    let base = safeName(c.name), n = 2;
    while (used.has(base.toLowerCase())) base = `${safeName(c.name)} ${n++}`;
    used.add(base.toLowerCase());
    files.push({ path: `Clients/${base}.md`, content: clientMarkdown(c, now) });
    index.push(base);
  }
  files.unshift({ path: "Clients.md", content: indexNote(index, now) });
  return files;
}

const PLACEHOLDER = new Set(["_Nothing yet._", "_No entries yet._"]);
export interface ParsedNote { sections: Record<string, string>; /** the file still has its Log heading, so entries missing from it were deleted on purpose */ hasLog: boolean; log: { id: string | null; date: string | null; body: string }[] }

/** Reads a note written by clientMarkdown (and edited since) back into its sections and log entries. Profile, Form reviews, Recent training and the properties are Ledger's and are skipped. */
export function parseNote(md: string): ParsedNote {
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  let i = 0;
  if (lines[0]?.trim() === "---") { i = 1; while (i < lines.length && lines[i].trim() !== "---") i++; i++; }
  const heads = new Map<string, string>(NOTE_SECTIONS.map((s) => [`## ${s.label}`, s.key]));
  heads.set("## Log", "log");
  const managed = new Set(["## Profile", "## Form reviews", "## Recent training"]);
  const buf: Record<string, string[]> = {};
  let cur: string | null = null;
  for (; i < lines.length; i++) {
    const t = lines[i].trimEnd();
    if (heads.has(t)) { cur = heads.get(t)!; buf[cur] = []; continue; }
    if (managed.has(t)) { cur = null; continue; }
    if (cur) buf[cur].push(lines[i]);
  }
  const text = (ls: string[]) => { const t = norm(ls.join("\n")); return PLACEHOLDER.has(t) ? "" : unbody(t); };
  const sections: Record<string, string> = {};
  for (const s of NOTE_SECTIONS) if (buf[s.key]) sections[s.key] = text(buf[s.key]);
  const log: ParsedNote["log"] = [];
  if (buf.log) {
    let head: string | null = null, acc: string[] = [];
    const flush = () => {
      if (head === null) return;
      const m = /^### (\d{4}-\d{2}-\d{2})(?:\s+<!--id:([\w-]+)-->)?\s*(.*)$/.exec(head);
      const rest = m ? m[3] : head.slice(4);
      const b = text([...(rest ? [rest] : []), ...acc]);
      if (b) log.push({ id: m?.[2] ?? null, date: m?.[1] ?? null, body: b });
    };
    for (const l of buf.log) { if (/^### /.test(l)) { flush(); head = l.trimEnd(); acc = []; } else if (head !== null) acc.push(l); else if (l.trim() && !PLACEHOLDER.has(l.trim())) { head = "### "; acc = [l]; } }
    flush();
  }
  return { sections, hasLog: !!buf.log, log };
}

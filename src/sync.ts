import { create } from "zustand";
import { api, ApiError, loadAuth, saveAuth, setToken, type Account } from "./api";
import { Browser } from "@capacitor/browser";
import { App as CapApp } from "@capacitor/app";
import { HOME, isNative } from "./native";
import { db, KINDS, LedgerDB, onRowChange, openDb, type SyncKind } from "./db";
import { watch } from "./live";
import type { FormLink } from "./types";
import type { Reminder } from "./lib/reminders";

/** Offline-first sync. Rows are written locally, queued in an outbox and pushed when online. Last write wins per row. */
export interface Assignment { id: string; name: string; payload: { meso: unknown; split: unknown; mode?: string; effort?: string; tms?: unknown }; note: string | null; state: string; created: number; coach: string; /** the coach started it for you: it starts by itself when the app is open */ auto?: number }
export interface CoachComment { id: string; sessionId: string | null; body: string; created: number; coach: string; fromClient?: number; /** 'program' when the coach changed the plan */ kind?: string | null; /** the block that changed */ ref?: string | null }
interface SyncUI {
  user: Account | null; phase: "out" | "booting" | "in";
  status: "idle" | "syncing" | "offline" | "error"; last: number | null; error: string | null; pending: number;
  assignments: Assignment[]; comments: CoachComment[]; /** form review videos the coach saved for you */ forms: FormLink[]; /** reminders your coach set */ reminders: Reminder[]; seenComments: number; /** ids of notices the client has dismissed or followed */ dismissed: string[];
}
export const useSync = create<SyncUI>(() => ({ user: null, phase: "out", status: "idle", last: null, error: null, pending: 0, assignments: [], comments: [], forms: [], reminders: [], seenComments: 0, dismissed: [] }));

let uid = "";
let applying = false;
let outbox = new Map<string, number>();
let afterPull: () => Promise<void> | void = () => {};
export const setAfterPull = (fn: typeof afterPull) => { afterPull = fn; };

const okey = (k: string, id: string) => `${k}\u0000${id}`;
const boxKey = () => `ledger.outbox.${uid}`;
const sinceKey = () => `ledger.since.${uid}`;
const persistBox = () => { useSync.setState({ pending: outbox.size }); try { localStorage.setItem(boxKey(), JSON.stringify([...outbox])); } catch { /* storage blocked */ } };
let fails = 0;
let stopLive: () => void = () => {};
const seenKey = () => `ledger.seen.${uid}`;
/** Marks the coach's messages as read, which clears the badge. */
export function markSeen() {
  const t = Math.max(0, ...useSync.getState().comments.filter((c) => !c.fromClient).map((c) => c.created));
  if (t <= useSync.getState().seenComments) return;
  useSync.setState({ seenComments: t });
  try { localStorage.setItem(seenKey(), String(t)); } catch { /* storage blocked */ }
}
const dismissKey = () => `ledger.notices.${uid}`;
/** Marks a notice as followed or dismissed, on this device. */
export function dismissNotice(...ids: string[]) {
  const dismissed = [...new Set([...useSync.getState().dismissed, ...ids])].slice(-200);
  useSync.setState({ dismissed });
  try { localStorage.setItem(dismissKey(), JSON.stringify(dismissed)); } catch { /* storage blocked */ }
}
export type Notice = { id: string; kind: "assign" | "program"; title: string; text: string; coach: string; created: number; go: "train" | "plan" };
const WEEK = 7 * 864e5;
/** What the coach did that the client has not followed yet: programs waiting to be started and plan changes from the last week. */
export function noticesOf(s: { assignments: Assignment[]; comments: CoachComment[]; dismissed: string[] }): Notice[] {
  const gone = new Set(s.dismissed);
  const out: Notice[] = [];
  for (const a of s.assignments) if (a.state === "sent" && !gone.has(a.id)) out.push({ id: a.id, kind: "assign", title: `${a.coach} sent you a program`, text: `${a.name}${a.note ? `: ${a.note}` : ""}`, coach: a.coach, created: a.created, go: "train" });
  for (const c of s.comments) if (c.kind === "program" && !c.fromClient && !gone.has(c.id) && Date.now() - c.created < WEEK) out.push({ id: c.id, kind: "program", title: `${c.coach} changed your program`, text: c.body.replace(/^I updated your program:?\.?\s*/, "").split("\n").filter(Boolean).slice(0, 3).map((l) => l.replace(/^- /, "")).join(". ") || "Open Plan to see what is new.", coach: c.coach, created: c.created, go: "plan" });
  return out.sort((a, b) => b.created - a.created);
}
let knownNotices: Set<string> | null = null;

/** Coach messages the client has not opened yet. */
export const unreadCount = (s: { comments: CoachComment[]; seenComments: number }) => s.comments.filter((c) => !c.fromClient && c.created > s.seenComments).length;
/** Tells the screen (and the phone, when the app is closed) about notices that arrived since the last sync. The first sync of a session only learns what is already there. */
function announceNew() {
  const now = noticesOf(useSync.getState());
  const fresh = knownNotices ? now.filter((n) => !knownNotices!.has(n.id)) : [];
  knownNotices = new Set([...(knownNotices ?? []), ...now.map((n) => n.id)]);
  if (!fresh.length) return;
  const n = fresh[0];
  window.dispatchEvent(new CustomEvent("ledger:notice", { detail: fresh.length > 1 ? `${fresh.length} updates from your coach` : n.title }));
  if (document.visibilityState === "hidden") void import("./native").then((m) => m.notifyNow(n.title, n.text));
}
let timer: ReturnType<typeof setTimeout> | undefined;
const schedule = (ms = 2500) => { clearTimeout(timer); timer = setTimeout(() => void syncNow(), ms); };

onRowChange((kind, id) => {
  if (applying || !uid) return;
  outbox.set(okey(kind, id), Date.now()); persistBox(); schedule();
});

const table = (k: SyncKind) => db.table(k);
const dbKey = (k: SyncKind) => (k === "settings" || k === "kv" ? "key" : "id");

export async function markAllDirty() {
  const now = Date.now();
  for (const k of KINDS) for (const key of await table(k).toCollection().primaryKeys()) outbox.set(okey(k, String(key)), now);
  persistBox(); schedule(500);
}
export async function resetRemote() {
  outbox = new Map(); persistBox();
  try { localStorage.removeItem(sinceKey()); } catch { /* storage blocked */ }
  try { await api("/api/reset", {}); } catch { /* offline: server rows are replaced by the next full push */ }
}

let running = false, again = false;
export async function syncNow(): Promise<boolean> {
  if (!uid) return false;
  if (running) { again = true; return false; }
  running = true;
  useSync.setState({ status: "syncing" });
  try {
    let pulled = 0;
    for (let round = 0; round < 20; round++) {
      const batch = [...outbox].slice(0, 300);
      const push = [];
      for (const [k, ts] of batch) {
        const [kind, id] = k.split("\u0000") as [SyncKind, string];
        const row = await table(kind).get(id);
        push.push(row ? { kind, id, data: row, ts } : { kind, id, data: null, ts, deleted: true });
      }
      const since = Number(localStorage.getItem(sinceKey()) ?? 0) || 0;
      const r = await api<{ docs: { kind: SyncKind; id: string; data: unknown; ts: number; deleted: boolean }[]; cursor: number; more: boolean; assignments: Assignment[]; comments: CoachComment[]; forms?: FormLink[]; reminders?: Reminder[]; user: Account }>("/api/sync", { since, push });
      for (const [k, ts] of batch) if (outbox.get(k) === ts) outbox.delete(k);
      persistBox();
      applying = true;
      try {
        for (const d of r.docs) {
          if (outbox.has(okey(d.kind, d.id))) continue;
          if (d.deleted) await table(d.kind).delete(d.id); else await table(d.kind).put(d.data);
          pulled++;
        }
      } finally { applying = false; }
      try { localStorage.setItem(sinceKey(), String(r.cursor)); } catch { /* storage blocked */ }
      useSync.setState({ assignments: r.assignments, comments: r.comments, forms: r.forms ?? [], reminders: r.reminders ?? [] });
      announceNew();
      if (JSON.stringify(r.user) !== JSON.stringify(useSync.getState().user)) { useSync.setState({ user: r.user }); saveAuth({ token: loadAuth()?.token ?? "", user: r.user }); }
      if (!r.more && outbox.size === 0) break;
    }
    if (pulled) await afterPull();
    fails = 0;
    useSync.setState({ status: "idle", last: Date.now(), error: null });
    return true;
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) { await logout(false); return false; }
    useSync.setState({ status: e instanceof ApiError && e.status === 0 ? "offline" : "error", error: (e as Error).message });
    // retry with a growing pause (5 s, 10 s, 20 s ... up to 5 min) so a bad connection recovers without a tap
    fails++; again = false; schedule(Math.min(300_000, 5000 * 2 ** Math.min(fails - 1, 6)));
    return false;
  } finally {
    running = false;
    if (again) { again = false; schedule(300); }
  }
}

/** Copies data from the pre-account "ledger" database into a new account, once per device. */
async function claimLegacy() {
  try {
    if (localStorage.getItem("ledger.legacy.claimed")) return;
    const st = await db.settings.get("main");
    if (st?.onboarded) return;
    if (!(await (await import("dexie")).default.exists("ledger"))) return;
    const old = new LedgerDB("ledger");
    await old.open();
    const main = await old.settings.get("main");
    if (main?.onboarded !== false && main) {
      await db.transaction("rw", db.tables, async () => {
        await db.settings.put(main); await db.mesos.bulkPut(await old.mesos.toArray()); await db.sessions.bulkPut(await old.sessions.toArray());
        await db.feedback.bulkPut(await old.feedback.toArray()); await db.adjustments.bulkPut(await old.adjustments.toArray());
        await db.bodyweight.bulkPut(await old.bodyweight.toArray()); await db.body.bulkPut(await old.body.toArray()); await db.pains.bulkPut(await old.pains.toArray()); await db.kv.bulkPut(await old.kv.toArray());
      });
      localStorage.setItem("ledger.legacy.claimed", uid);
    }
    old.close();
  } catch { /* nothing to claim */ }
}

/** Opens the account's database, pulls the latest data, then hands control to the app. */
export async function enterAccount(user: Account) {
  useSync.setState({ user, phase: "booting", assignments: [], comments: [], forms: [], reminders: [] });
  try { for (const k of ["invite", "coach"]) sessionStorage.removeItem(`ledger.${k}`); } catch { /* blocked */ }
  uid = user.id;
  openDb(user.id);
  try { useSync.setState({ seenComments: Number(localStorage.getItem(seenKey())) || 0 }); } catch { /* blocked */ }
  knownNotices = null;
  try { useSync.setState({ dismissed: JSON.parse(localStorage.getItem(dismissKey()) ?? "[]") }); } catch { useSync.setState({ dismissed: [] }); }
  try { outbox = new Map(JSON.parse(localStorage.getItem(boxKey()) ?? "[]")); } catch { outbox = new Map(); }
  useSync.setState({ pending: outbox.size });
  const first = localStorage.getItem(sinceKey()) == null;
  if (first) await Promise.race([syncNow(), new Promise((r) => setTimeout(r, 8000))]);
  await claimLegacy();
  if (outbox.size === 0 && (await db.settings.count()) > 0 && first) await markAllDirty();
  await afterPull();
  useSync.setState({ phase: "in" });
  void syncNow();
  // live sync: any other device, a coach or a client poking this account makes it sync at once
  stopLive(); stopLive = watch(() => { void syncNow(); window.dispatchEvent(new Event("ledger:poke")); });
}

export async function authenticate(kind: "login" | "signup", body: Record<string, unknown>) {
  const r = await api<{ token: string; user: Account }>(`/api/${kind}`, body);
  setToken(r.token); saveAuth(r);
  await enterAccount(r.user);
}
export async function resume() {
  const a = loadAuth();
  if (!a) { useSync.setState({ phase: "out" }); return; }
  setToken(a.token);
  await enterAccount(a.user);
}
export async function logout(tellServer = true) {
  if (tellServer) { await syncNow().catch(() => {}); try { await api("/api/logout", {}); } catch { /* offline */ } }
  clearTimeout(timer); stopLive(); stopLive = () => {};
  setToken(null); saveAuth(null); uid = "";
  knownNotices = null;
  useSync.setState({ user: null, phase: "out", assignments: [], comments: [], forms: [], reminders: [], status: "idle", dismissed: [] });
  await afterPull();
}
export async function joinCoach(code: string) {
  const r = await api<{ user: Account }>("/api/join", { code });
  useSync.setState({ user: r.user }); saveAuth({ token: loadAuth()?.token ?? "", user: r.user });
}

for (const ev of ["online", "focus"] as const) window.addEventListener(ev, () => void syncNow());
setInterval(() => { if (document.visibilityState === "visible") void syncNow(); }, 60_000);


/* ---- Sign in with Google ---- */
const GV = "ledger.gv";
const b64u = (u: Uint8Array) => btoa(String.fromCharCode(...u)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export const googleEnabled = () => api<{ google: boolean }>("/api/config").then((c) => c.google).catch(() => false);

/** Opens Google in the browser (a Custom Tab in the app). A random verifier stays on this device; only its hash goes to the server. */
export async function googleStart(coachCode?: string, invite?: string) {
  const verifier = b64u(crypto.getRandomValues(new Uint8Array(48)));
  try { localStorage.setItem(GV, verifier); } catch { throw new Error("Storage is blocked, so Google sign-in cannot work."); }
  const challenge = b64u(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))));
  const q = new URLSearchParams({ c: challenge, ...(isNative ? { app: "1" } : {}), ...(coachCode ? { code: coachCode } : {}), ...(invite ? { inv: invite } : {}) });
  const url = `${HOME}/api/google/start?${q}`;
  if (isNative) await Browser.open({ url }); else location.href = url;
}

/** Trades the one-time code from the redirect for a session. */
export async function googleFinish(code: string) {
  let v = "";
  try { v = localStorage.getItem(GV) ?? ""; localStorage.removeItem(GV); } catch { /* storage blocked */ }
  const r = await api<{ token: string; user: Account }>("/api/google/exchange", { code, v });
  setToken(r.token); saveAuth(r);
  await enterAccount(r.user);
}

/** Picks up the return from Google: a #gcode on the web, a deep link in the app. Returns true when it handled one. */
export function watchGoogleReturn(onError: (m: string) => void) {
  const run = (code: string) => { try { void Browser.close(); } catch { /* not open */ } googleFinish(code).catch((e) => onError((e as Error).message)); };
  const m = /gcode=([\w-]+)/.exec(location.hash);
  if (m) { history.replaceState(null, "", location.pathname); run(m[1]); return true; }
  const why = new URLSearchParams(location.search).get("signin");
  if (why) { history.replaceState(null, "", location.pathname); onError(why === "cancelled" ? "Google sign-in was cancelled." : "Google sign-in did not finish. Try again."); }
  if (isNative) void CapApp.addListener("appUrlOpen", (e) => { const c = /[?&]code=([\w-]+)/.exec(e.url); if (e.url.includes("://signin") && c) run(c[1]); });
  return false;
}

/** Updates the signed-in account after a call that returns it. */
export function setUser(user: Account) { useSync.setState({ user }); saveAuth({ token: loadAuth()?.token ?? "", user }); }
/** Sends the coach a message, optionally tied to one session, and pulls it back so it shows in the thread. */
export async function sendMessage(body: string, sessionId?: string) { await api("/api/message", { body, sessionId }); await syncNow(); }
export async function deleteMessage(id: string) { await api("/api/message", { id }, "DELETE"); await syncNow(); }
/** Finishes a password reset or email confirmation that arrived as a link. */
export async function resetPassword(token: string, password: string) {
  const r = await api<{ token: string; user: Account }>("/api/password/reset", { token, password });
  setToken(r.token); saveAuth(r); await enterAccount(r.user);
}

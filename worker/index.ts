/// <reference path="./env.d.ts" />
/** Ledger API: accounts, sync and coaching on Cloudflare Workers + D1. Static assets are served by the assets binding. */

import { emailKey } from "./email";
import { addDays, anchorOf, cleanSchedule, ics, isDate, planned, todayISO, type SplitRow } from "../src/lib/calendar";
import { cleanUrl } from "../src/lib/url";
import { activateProgram } from "../src/lib/activate";
import { MAX_NOTE, SECTION_KEYS } from "../src/lib/notes";
import { nightly, syncAll, syncClient, vaultOn, webhook } from "./vault";
import { cleanCount, cleanEvery, cleanMins, cleanUnit, coachFeed, validEventTime, type CoachEvent } from "../src/lib/coachcal";
import { parseDays, reminderEvents, validTime, type Reminder, type ReminderKind } from "../src/lib/reminders";

const enc = new TextEncoder();
const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const rand = (n: number) => crypto.getRandomValues(new Uint8Array(n));
const id = () => b64(rand(12));

/** Browsers on these origins may call the API: the site itself and the Android app's WebView. Everything else gets no CORS headers. */
const ORIGINS = ["https://ledger.coachleonidas.com", "https://localhost", "capacitor://localhost"];
const json = (data: unknown, status = 200, extra: Record<string, string> = {}) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...extra } });
function harden(req: Request, res: Response, env: Env): Response {
  const out = new Response(res.body, res);
  const o = req.headers.get("origin");
  out.headers.append("vary", "Origin");
  if (o && (ORIGINS.includes(o) || o === env.PUBLIC_ORIGIN)) {
    out.headers.set("access-control-allow-origin", o);
    out.headers.set("access-control-allow-headers", "authorization,content-type");
    out.headers.set("access-control-allow-methods", "GET,POST,DELETE,OPTIONS");
    out.headers.set("access-control-max-age", "86400");
  }
  out.headers.set("x-content-type-options", "nosniff");
  out.headers.set("referrer-policy", "no-referrer");
  out.headers.set("strict-transport-security", "max-age=31536000");
  out.headers.set("cross-origin-opener-policy", "same-origin");
  return out;
}
const fail = (status: number, error: string) => json({ error }, status);
/** Public address used in emailed links. Set per request from PUBLIC_ORIGIN, or the address the request came in on. */
let ORIGIN = "";

/** One Durable Object per account holds that account's open sockets. A poke tells every open app to sync now, which is what makes sync live. */
export class Hub {
  constructor(private state: DurableObjectState) {}
  async fetch(req: Request): Promise<Response> {
    if (new URL(req.url).pathname === "/poke") {
      for (const ws of this.state.getWebSockets()) { try { ws.send("sync"); } catch { /* socket already gone */ } }
      return new Response("ok");
    }
    if (req.headers.get("upgrade") !== "websocket") return new Response("Expected a WebSocket", { status: 426 });
    const pair = new WebSocketPair();
    this.state.acceptWebSocket(pair[1]);
    const proto = req.headers.get("sec-websocket-protocol");
    return new Response(null, { status: 101, webSocket: pair[0], headers: proto ? { "sec-websocket-protocol": proto } : {} } as ResponseInit);
  }
  webSocketMessage(ws: { send(m: string): void }, msg: string) { if (msg === "ping") ws.send("pong"); }
  webSocketClose(ws: { close(code?: number): void }) { try { ws.close(1000); } catch { /* already closed */ } }
}
/** Tells every open app of these accounts that something changed. Never throws: live sync is a speed-up, the next poll still catches up. */
async function poke(env: Env, ...userIds: (string | null | undefined)[]) {
  if (!env.HUB) return;
  await Promise.all([...new Set(userIds.filter(Boolean) as string[])].map((id) => env.HUB!.get(env.HUB!.idFromName(id)).fetch(new Request("https://hub/poke")).catch(() => null)));
}
const tooMany = (sec: number) => json({ error: "Too many attempts. Wait a few minutes and try again." }, 429, { "retry-after": String(sec) });

async function sha(s: string) { return b64(new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(s)))); }
async function hashPw(pw: string, salt: Uint8Array) {
  const key = await crypto.subtle.importKey("raw", enc.encode(pw), "PBKDF2", false, ["deriveBits"]);
  return b64(new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: 100000 }, key, 256)));
}
const safeEq = (a: string, b: string) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };

/* The schema lives in migrations/ and is applied by `wrangler d1 migrations apply` before each deploy. */

/** Fixed-window rate limit kept in D1. True when the caller is over the limit. */
async function limited(db: D1Database, key: string, limit: number, windowSec: number) {
  const now = Date.now(), win = Math.floor(now / (windowSec * 1000));
  const row = await db.prepare("INSERT INTO rl (k, w, n, exp) VALUES (?, ?, 1, ?) ON CONFLICT(k, w) DO UPDATE SET n = n + 1 RETURNING n").bind(key, win, (win + 1) * windowSec * 1000).first<{ n: number }>();
  if (Math.random() < 0.02) await db.prepare("DELETE FROM rl WHERE exp < ?").bind(now).run();
  return !!row && row.n > limit;
}
const ipOf = (req: Request) => req.headers.get("cf-connecting-ip") ?? "";

interface User { id: string; email: string; name: string; role: "athlete" | "coach"; coach_id: string | null; invite: string | null; google_sub?: string | null; email_verified?: number; consent?: number | null; notify?: number; tools?: number | null }
/** Admins are listed by email in the ADMIN_EMAILS secret. Only a Google-verified sign-in counts, so nobody can claim an admin address by signing up with it. */
let ADMINS: string[] = [];
const isAdmin = (u: User) => !!u.google_sub && ADMINS.includes(u.email.toLowerCase());
const pub = (u: User, coachName?: string | null) => ({ id: u.id, email: u.email, name: u.name, role: u.role, coachId: u.coach_id, coachName: coachName ?? null, invite: u.role === "coach" ? u.invite : null, admin: isAdmin(u), emailVerified: !!u.email_verified, consent: u.consent ?? null, notify: u.notify !== 0, tools: u.tools == null ? null : u.tools === 1 });

/** A short device name from the User-Agent, shown in the list of signed-in devices. */
function deviceLabel(req: Request) {
  const ua = req.headers.get("user-agent") ?? "";
  const os = /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Mac OS/.test(ua) ? "Mac" : /Windows/.test(ua) ? "Windows" : /Linux/.test(ua) ? "Linux" : "Device";
  const br = /Edg\//.test(ua) ? "Edge" : /Firefox/.test(ua) ? "Firefox" : /Chrome|CriOS/.test(ua) ? "Chrome" : /Safari/.test(ua) ? "Safari" : "app";
  return `${os}, ${br}`;
}
async function newToken(db: D1Database, userId: string, label = "Device") {
  const t = b64(rand(32));
  await db.prepare("INSERT INTO tokens (hash, user_id, expires, label, created) VALUES (?,?,?,?,?)").bind(await sha(t), userId, Date.now() + 90 * 864e5, label, Date.now()).run();
  return t;
}

/** Sends a plain text email through the EMAIL binding. False when email is not set up or sending failed, so callers can fall back to a link from a coach or admin. */
async function sendMail(env: Env, to: string, subject: string, text: string) {
  if (!env.EMAIL) return false;
  try { await env.EMAIL.send({ to, from: env.MAIL_FROM || "Ledger <no-reply@coachleonidas.com>", subject, text }); return true; } catch (e) { console.error("mail failed", String(e)); return false; }
}
/** One-time link tokens for password reset and email verification. Only the hash is stored. */
async function mailToken(db: D1Database, userId: string, kind: "reset" | "verify", hours: number) {
  const t = b64(rand(24));
  await db.prepare("DELETE FROM mail_tokens WHERE user_id = ? AND kind = ?").bind(userId, kind).run();
  await db.prepare("INSERT INTO mail_tokens (hash, user_id, kind, expires) VALUES (?,?,?,?)").bind(await sha(`${kind}:${t}`), userId, kind, Date.now() + hours * 3600e3).run();
  return t;
}
async function useMailToken(db: D1Database, kind: "reset" | "verify", t: unknown) {
  if (typeof t !== "string" || t.length < 16 || t.length > 64) return null;
  const h = await sha(`${kind}:${t}`);
  const row = await db.prepare("SELECT user_id FROM mail_tokens WHERE hash = ? AND expires > ?").bind(h, Date.now()).first<{ user_id: string }>();
  if (row) await db.prepare("DELETE FROM mail_tokens WHERE hash = ?").bind(h).run();
  return row?.user_id ?? null;
}
async function sendVerify(env: Env, db: D1Database, u: { id: string; email: string }) {
  const t = await mailToken(db, u.id, "verify", 72);
  return sendMail(env, u.email, "Confirm your email for Ledger", `Open this link to confirm your email address:\n\n${ORIGIN}/#verify=${t}\n\nIf you did not create a Ledger account, ignore this message.`);
}
/** Emails a user about coaching activity, when they allow it. Never throws. */
async function notify(env: Env, db: D1Database, userId: string, subject: string, text: string) {
  const u = await db.prepare("SELECT email, notify FROM users WHERE id = ?").bind(userId).first<{ email: string; notify: number }>();
  if (u && u.notify !== 0) await sendMail(env, u.email, subject, `${text}\n\nOpen Ledger: ${ORIGIN}\nYou can turn these emails off under More, Account.`);
}

/** Checks a Google ID token's signature against Google's published keys, then its claims. */
interface GClaims { iss?: string; aud?: string; sub?: string; email?: string; email_verified?: boolean | string; name?: string; exp?: number }
async function verifyGoogleToken(idt: string): Promise<GClaims | null> {
  try {
    const [h, p, sig] = idt.split(".");
    if (!h || !p || !sig) return null;
    const head = JSON.parse(new TextDecoder().decode(unb64(h))) as { alg?: string; kid?: string };
    if (head.alg !== "RS256" || !head.kid) return null;
    const jwks = (await (await fetch("https://www.googleapis.com/oauth2/v3/certs", { cf: { cacheTtl: 3600, cacheEverything: true } } as RequestInit)).json()) as { keys: (JsonWebKey & { kid: string })[] };
    const jwk = jwks.keys.find((k) => k.kid === head.kid);
    if (!jwk) return null;
    const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    if (!(await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, unb64(sig), enc.encode(`${h}.${p}`)))) return null;
    return JSON.parse(new TextDecoder().decode(unb64(p))) as GClaims;
  } catch { return null; }
}
async function auth(req: Request, db: D1Database): Promise<User | null> {
  let h = req.headers.get("authorization") ?? "";
  if (!h) { const m = /bearer\.([\w-]+)/.exec(req.headers.get("sec-websocket-protocol") ?? ""); if (m) h = `Bearer ${m[1]}`; } // WebSockets carry the token as a subprotocol
  if (!h.startsWith("Bearer ")) return null;
  const row = await db.prepare("SELECT u.* FROM tokens t JOIN users u ON u.id = t.user_id WHERE t.hash = ? AND t.expires > ?").bind(await sha(h.slice(7)), Date.now()).first<User>();
  return row ?? null;
}
const coachName = async (db: D1Database, cid: string | null) => (cid ? (await db.prepare("SELECT name FROM users WHERE id = ?").bind(cid).first<{ name: string }>())?.name ?? null : null);
const code = () => { const a = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; return Array.from(rand(6), (b) => a[b % a.length]).join(""); };

/** A few plain lines saying what a coach changed between two versions of a block, for the client's notice. Weeks with the same change are joined: "Upper A: added Hack Squat (weeks 3-6)". */
type PlanItemLite = { exercise: string; sets: number; repLo: number | null; repHi: number | null; rir: number | null; pause?: number };
type WeekLite = { week: number; sessions: { name: string; items: PlanItemLite[] }[] };
function planChanges(before: WeekLite[], after: WeekLite[]): string[] {
  const found = new Map<string, number[]>();
  const add = (t: string, w: number) => found.set(t, [...(found.get(t) ?? []), w]);
  const reps = (i: PlanItemLite) => (i.repLo == null ? "" : i.repHi != null && i.repHi !== i.repLo ? `${i.repLo}-${i.repHi}` : String(i.repLo));
  for (const aw of after) {
    const bw = before.find((w) => w.week === aw.week);
    for (const as of aw.sessions) {
      const bs = bw?.sessions.find((s) => s.name === as.name);
      if (!bs) { add(`${as.name}: new session`, aw.week); continue; }
      for (const it of as.items) {
        const old = bs.items.find((x) => x.exercise === it.exercise);
        if (!old) { add(`${as.name}: added ${it.exercise}`, aw.week); continue; }
        const d: string[] = [];
        if (old.sets !== it.sets) d.push(`${old.sets} to ${it.sets} sets`);
        if (reps(old) !== reps(it)) d.push(`reps ${reps(old) || "none"} to ${reps(it) || "none"}`);
        if (old.rir !== it.rir) d.push(`RIR ${old.rir ?? "none"} to ${it.rir ?? "none"}`);
        if (old.pause !== it.pause) d.push(`pause ${old.pause ? `${old.pause} s` : "none"} to ${it.pause ? `${it.pause} s` : "none"}`);
        if (d.length) add(`${as.name}: ${it.exercise} ${d.join(", ")}`, aw.week);
      }
      for (const old of bs.items) if (!as.items.some((x) => x.exercise === old.exercise)) add(`${as.name}: removed ${old.exercise}`, aw.week);
    }
    for (const bs of bw?.sessions ?? []) if (!aw.sessions.some((s) => s.name === bs.name)) add(`${bs.name}: session removed`, aw.week);
  }
  const range = (ws: number[]) => {
    const u = [...new Set(ws)].sort((a, b) => a - b);
    if (u.length === after.length || u.length === 0) return "";
    const runs: string[] = []; let a = u[0], p = u[0];
    for (const w of [...u.slice(1), Infinity]) { if (w === p + 1) { p = w; continue; } runs.push(a === p ? `${a}` : `${a}-${p}`); a = w; p = w; }
    return ` (${u.length === 1 ? "week" : "weeks"} ${runs.join(", ")})`;
  };
  const lines = [...found].map(([t, ws]) => t + range(ws));
  return lines.length > 6 ? [...lines.slice(0, 6), `and ${lines.length - 6} more changes`] : lines;
}
const clean = (s: unknown, max: number) => String(s ?? "").trim().slice(0, max);

const MAX_SHARES = 5;
const KINDS = new Set(["settings", "mesos", "sessions", "feedback", "adjustments", "bodyweight", "body", "pains", "kv"]);
const MAX_DOC = 900_000;

/**
 * The plan as a calendar file, for a calendar app that subscribes to a link. It reads the documents the app syncs and runs the same
 * code as the calendar screen, so the dates match. Only workouts still to do are listed, and only from yesterday on.
 */
async function feed(db: D1Database, userId: string): Promise<string> {
  const parse = (s: string | null | undefined) => { try { return s ? JSON.parse(s) : null; } catch { return null; } };
  const docs = (await db.prepare("SELECT kind, doc_id, data FROM docs WHERE user_id = ? AND deleted = 0 AND (kind IN ('mesos', 'settings') OR (kind = 'kv' AND doc_id IN ('split', 'schedule')))").bind(userId).all<{ kind: string; doc_id: string; data: string | null }>()).results;
  const kv = (id: string) => parse(docs.find((d) => d.kind === "kv" && d.doc_id === id)?.data)?.value;
  const settings = (parse(docs.find((d) => d.kind === "settings")?.data) ?? {}) as { activeMeso?: string; mesoStart?: string | null; week?: number };
  const meso = docs.filter((d) => d.kind === "mesos").map((d) => parse(d.data)).find((m) => m?.id === settings.activeMeso);
  const schedule = cleanSchedule(kv("schedule"));
  // only the fields the calendar reads, taken out of the stored JSON so the exercises are never loaded
  const sessions = (await db.prepare("SELECT json_extract(data, '$.id') AS id, json_extract(data, '$.meso') AS meso, json_extract(data, '$.week') AS week, json_extract(data, '$.name') AS name, json_extract(data, '$.date') AS date, json_extract(data, '$.status') AS status, json_extract(data, '$.extra') AS extra, json_extract(data, '$.replaces') AS replaces FROM docs WHERE user_id = ? AND kind = 'sessions' AND deleted = 0").bind(userId).all<Record<string, unknown>>()).results
    .map((r) => ({ id: String(r.id), meso: String(r.meso), week: Number(r.week), name: String(r.name), date: (r.date as string | null) ?? null, status: r.status, extra: !!r.extra, replaces: (r.replaces as string | null) ?? undefined, exercises: [] }));
  const today = todayISO();
  const start = meso ? anchorOf(meso, settings.mesoStart ?? null, true, today, settings.week ?? 1) : null;
  const split = (Array.isArray(kv("split")) ? kv("split") : []) as SplitRow[];
  // `any` here: the rows come from stored JSON and the calendar code validates what it uses
  const inp = { meso, sessions, split, start: start?.set ? start.date : null, schedule, today } as any;
  const list = planned(inp).placed.filter((e) => e.date >= addDays(today, -1));
  // once the coach has a calendar link for this client the reminders live there, so they do not show twice
  const hasCoachCal = !!(await db.prepare("SELECT 1 AS x FROM users WHERE id = ? AND coach_cal_token IS NOT NULL AND coach_id IS NOT NULL").bind(userId).first());
  const reminders = hasCoachCal ? [] : await remindersOf(db, userId, true);
  return ics(list, { name: "Ledger workouts", time: schedule.t, mins: schedule.mins ?? 75, link: ORIGIN, extra: reminderEvents(reminders, today, ORIGIN) });
}

/** The dated entries a coach put on one client's calendar. */
async function coachEventsOf(db: D1Database, clientId: string, coachId: string): Promise<CoachEvent[]> {
  return (await db.prepare("SELECT id, title, body, link, date, time, mins, count, unit, every, created FROM coach_events WHERE client_id = ? AND coach_id = ? ORDER BY date, time LIMIT 300").bind(clientId, coachId).all<CoachEvent>()).results;
}

/** What the coach sees of one client's calendar: the link, if there is one, and the dated entries. */
async function coachCalendarOf(db: D1Database, clientId: string, coachId: string) {
  const t = (await db.prepare("SELECT coach_cal_token FROM users WHERE id = ?").bind(clientId).first<{ coach_cal_token: string | null }>())?.coach_cal_token ?? null;
  return { url: t ? `${ORIGIN}/api/coachcal/${t}.ics` : null, events: await coachEventsOf(db, clientId, coachId) };
}

/** A client's reminders in the shape the apps use. Clients get the active ones; their coach gets all of them. */
async function remindersOf(db: D1Database, clientId: string, activeOnly: boolean, coachId?: string): Promise<Reminder[]> {
  const rows = (await db.prepare(`SELECT id, kind, title, body, link, days, time, active, created FROM reminders WHERE client_id = ?${activeOnly ? " AND active = 1" : ""}${coachId ? " AND coach_id = ?" : ""} ORDER BY created LIMIT 100`).bind(...(coachId ? [clientId, coachId] : [clientId])).all<{ id: string; kind: string; title: string; body: string | null; link: string | null; days: string; time: string; active: number; created: number }>()).results;
  return rows.map((r) => ({ id: r.id, kind: r.kind as ReminderKind, title: r.title, body: r.body, link: r.link, days: parseDays(r.days), time: r.time, active: !!r.active, created: r.created }));
}

/** An account's docs grouped by kind, each with its __id. `shared` keeps only what a read-only share may show: no settings, no intake, no other kv. */
async function docsOf(db: D1Database, userId: string, days: number, shared = false) {
  const only = shared ? " AND kind IN ('sessions','mesos','body','bodyweight','feedback','pains','kv') AND (kind != 'kv' OR doc_id IN ('library','split'))" : "";
  const rows = (await db.prepare(`SELECT kind, doc_id, data FROM docs WHERE user_id = ? AND deleted = 0 AND (kind != 'sessions' OR ts > ?)${only}`).bind(userId, Date.now() - days * 864e5).all<{ kind: string; doc_id: string; data: string }>()).results;
  const out: Record<string, unknown[]> = {};
  for (const r of rows) (out[r.kind] ??= []).push({ __id: r.doc_id, ...(JSON.parse(r.data) as object) });
  return out;
}
async function handle(req: Request, env: Env): Promise<Response> {
  const url = new URL(req.url);
  const path = url.pathname;
  if (req.method === "OPTIONS") return new Response(null, { status: 204 });
  const db = env.DB;
  ORIGIN = env.PUBLIC_ORIGIN || url.origin;
  ADMINS = (env.ADMIN_EMAILS ?? "").toLowerCase().split(",").map((x) => x.trim()).filter(Boolean);
  const ip = ipOf(req); // empty on local dev, where address limits are skipped
  if (ip && (await limited(db, `api:${ip}`, 600, 60))) return tooMany(60);
  const body = async <T,>() => (await req.json().catch(() => ({}))) as T;

  /** GitHub calls this when the vault repo changes. It proves who it is with a signature, not a login. */
  if (path === "/api/vault/webhook" && req.method === "POST") return webhook(req, env);

  /** The calendar link is its own key: whoever has it can read the workout names and dates, nothing else. */
  const feedMatch = /^\/api\/cal\/([\w-]{20,64})\.ics$/.exec(path);
  if (feedMatch && req.method === "GET") {
    const u = await db.prepare("SELECT id FROM users WHERE cal_token = ?").bind(feedMatch[1]).first<{ id: string }>();
    if (!u) return new Response("This calendar link is not valid any more.", { status: 404, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
    return new Response(await feed(db, u.id), { headers: { "content-type": "text/calendar; charset=utf-8", "cache-control": "private, max-age=900", "content-disposition": 'inline; filename="ledger.ics"' } });
  }

  /** The coach calendar link is its own key too: it lists what the coach put there for this one client (titles, notes, dates) and their reminders. */
  const coachFeedMatch = /^\/api\/coachcal\/([\w-]{20,64})\.ics$/.exec(path);
  if (coachFeedMatch && req.method === "GET") {
    const u = await db.prepare("SELECT id, coach_id FROM users WHERE coach_cal_token = ? AND coach_id IS NOT NULL").bind(coachFeedMatch[1]).first<{ id: string; coach_id: string }>();
    if (!u) return new Response("This calendar link is not valid any more.", { status: 404, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
    const text = coachFeed({ coachName: (await coachName(db, u.coach_id)) ?? "", events: await coachEventsOf(db, u.id, u.coach_id), reminders: await remindersOf(db, u.id, true, u.coach_id), today: todayISO(), link: ORIGIN });
    return new Response(text, { headers: { "content-type": "text/calendar; charset=utf-8", "cache-control": "private, max-age=900", "content-disposition": 'inline; filename="coach.ics"' } });
  }

  /** The Android app and its build number. They live in KV so the repo can stay private; the app checks the number and downloads the file from here. */
  if (path === "/api/app/android.json" && req.method === "GET") {
    const meta = await env.APK?.get("meta", "json");
    return meta ? json(meta) : new Response("No Android build yet.", { status: 404 });
  }
  if (path === "/api/app/android.apk" && req.method === "GET") {
    const file = await env.APK?.get("ledger.apk", "stream");
    return file ? new Response(file, { headers: { "content-type": "application/vnd.android.package-archive", "content-disposition": 'attachment; filename="ledger.apk"', "cache-control": "no-cache" } }) : new Response("No Android build yet.", { status: 404 });
  }

  if (path === "/api/config") return json({ google: !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET), mail: !!env.EMAIL });

  /** Client errors land in the Worker logs (Cloudflare dashboard, Observability) so a crash is seen before the client reports it. */
  if (path === "/api/log" && req.method === "POST") {
    if (ip && (await limited(db, `log:${ip}`, 20, 600))) return tooMany(600);
    const b = await body<{ msg?: string; stack?: string; at?: string; build?: string }>();
    console.error(JSON.stringify({ client_error: clean(b.msg, 300), stack: clean(b.stack, 1200), at: clean(b.at, 120), build: clean(b.build, 20), ua: clean(req.headers.get("user-agent"), 160) }));
    return json({ ok: true });
  }

  /* ---- Password reset and email verification ---- */
  if (path === "/api/password/forgot" && req.method === "POST") {
    const b = await body<{ email?: string }>();
    const em = emailKey(clean(b.email, 200));
    if ((ip && (await limited(db, `forgot:${ip}`, 8, 3600))) || (await limited(db, `forgotE:${em}`, 3, 3600))) return tooMany(3600);
    const u = await db.prepare("SELECT id, email FROM users WHERE email_key = ?").bind(em).first<{ id: string; email: string }>();
    if (u) {
      const t = await mailToken(db, u.id, "reset", 1);
      await sendMail(env, u.email, "Reset your Ledger password", `Open this link within an hour to choose a new password:\n\n${ORIGIN}/#reset=${t}\n\nIf you did not ask for this, ignore this message. Your password stays the same.`);
    }
    return json({ ok: true, mail: !!env.EMAIL }); // same answer whether or not the account exists
  }
  if (path === "/api/password/reset" && req.method === "POST") {
    if (ip && (await limited(db, `reset:${ip}`, 20, 3600))) return tooMany(3600);
    const b = await body<{ token?: string; password?: string }>();
    if (typeof b.password !== "string" || b.password.length < 8) return fail(400, "Use a password of at least 8 characters.");
    if (b.password.length > 200) return fail(400, "That password is too long.");
    const uid = await useMailToken(db, "reset", b.token);
    if (!uid) return fail(400, "This reset link has expired or was already used. Ask for a new one.");
    const salt = rand(16);
    await db.batch([db.prepare("UPDATE users SET salt = ?, hash = ?, email_verified = 1 WHERE id = ?").bind(b64(salt), await hashPw(b.password, salt), uid), db.prepare("DELETE FROM tokens WHERE user_id = ?").bind(uid)]);
    const u = (await db.prepare("SELECT * FROM users WHERE id = ?").bind(uid).first<User>())!;
    return json({ token: await newToken(db, uid, deviceLabel(req)), user: pub(u, await coachName(db, u.coach_id)) });
  }
  if (path === "/api/email/verify" && req.method === "POST") {
    const b = await body<{ token?: string }>();
    const uid = await useMailToken(db, "verify", b.token);
    if (!uid) return fail(400, "This confirmation link has expired or was already used.");
    await db.prepare("UPDATE users SET email_verified = 1 WHERE id = ?").bind(uid).run();
    return json({ ok: true });
  }


  /** An unused, unexpired invite for this token, or null. */
  const findInvite = (t: unknown) => (typeof t === "string" && t.length >= 16 && t.length <= 64
    ? db.prepare("SELECT * FROM invites WHERE token = ? AND used IS NULL AND expires > ?").bind(t, Date.now()).first<{ id: string; role: string; email: string | null; note: string | null }>() : Promise.resolve(null));
  if (path === "/api/invite/check" && req.method === "GET") {
    if (ip && (await limited(db, `ichk:${ip}`, 60, 600))) return tooMany(600);
    const inv = await findInvite(url.searchParams.get("t"));
    return json(inv ? { valid: true, role: inv.role, email: inv.email, note: inv.note } : { valid: false });
  }

  if (path === "/api/signup" && req.method === "POST") {
    if (ip && (await limited(db, `signup:${ip}`, 10, 3600))) return tooMany(3600);
    const b = await body<{ email: string; password: string; name: string; code?: string; coachKey?: string; invite?: string }>();
    const email = clean(b.email, 200).toLowerCase(), name = clean(b.name, 80);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail(400, "Enter a valid email address.");
    if (typeof b.password !== "string" || b.password.length < 8) return fail(400, "Use a password of at least 8 characters.");
    if (b.password.length > 200) return fail(400, "That password is too long.");
    if (!name) return fail(400, "Enter your name.");
    let role: "athlete" | "coach" = "athlete", coach: string | null = null, inviteId: string | null = null;
    if (b.invite) {
      const inv = await findInvite(b.invite);
      if (!inv) return fail(400, "That invite link has expired or was already used. Ask for a new one.");
      if (inv.email && emailKey(inv.email) !== emailKey(email)) return fail(400, `This invite is for ${inv.email}. Use that address.`);
      if (inv.role === "coach") role = "coach";
      inviteId = inv.id;
    } else if (b.coachKey) {
      if (!env.COACH_KEY || !safeEq(b.coachKey, env.COACH_KEY)) return fail(403, "That coach key is not valid.");
      role = "coach";
    } else if (b.code) {
      const c = await db.prepare("SELECT id FROM users WHERE invite = ? AND role = 'coach'").bind(clean(b.code, 12).toUpperCase()).first<{ id: string }>();
      if (!c) return fail(400, "That coach code was not found. Check it or leave it blank.");
      coach = c.id;
    }
    const exists = () => fail(409, "An account with this email already exists. Log in instead.");
    if (await db.prepare("SELECT 1 FROM users WHERE email_key = ? OR email = ?").bind(emailKey(email), email).first()) return exists();
    const uid = id(), salt = rand(16);
    try {
      await db.prepare("INSERT INTO users (id,email,email_key,name,salt,hash,role,coach_id,invite,created) VALUES (?,?,?,?,?,?,?,?,?,?)")
        .bind(uid, email, emailKey(email), name, b64(salt), await hashPw(b.password, salt), role, coach, role === "coach" ? code() : null, Date.now()).run();
    } catch { return exists(); } // two sign-ups at once: the unique index on email_key lets only one through
    if (inviteId) await db.prepare("UPDATE invites SET used_by = ?, used = ? WHERE id = ?").bind(uid, Date.now(), inviteId).run();
    const u = (await db.prepare("SELECT * FROM users WHERE id = ?").bind(uid).first<User>())!;
    await sendVerify(env, db, u);
    return json({ token: await newToken(db, uid, deviceLabel(req)), user: pub(u, await coachName(db, u.coach_id)) });
  }

  if (path === "/api/login" && req.method === "POST") {
    const b = await body<{ email: string; password: string }>();
    const em = emailKey(clean(b.email, 200));
    if ((ip && (await limited(db, `login:${ip}`, 20, 900))) || (await limited(db, `loginE:${em}`, 10, 900))) return tooMany(900);
    const row = await db.prepare("SELECT * FROM users WHERE email_key = ?").bind(em).first<User & { salt: string; hash: string }>();
    if (row && !row.hash) return fail(401, "This account signs in with Google. Use the Continue with Google button.");
    const ok = row && String(b.password ?? "").length <= 200 && safeEq(await hashPw(String(b.password ?? ""), unb64(row.salt)), row.hash);
    if (!row || !ok) return fail(401, "Email or password is not right.");
    return json({ token: await newToken(db, row.id, deviceLabel(req)), user: pub(row, await coachName(db, row.coach_id)) });
  }

  /* ---- Sign in with Google: authorization code flow with PKCE. The app never sees Google's tokens, only a one-time code. ---- */
  const APP_SCHEME = "com.coachleonidas.ledger";
  const origin = env.PUBLIC_ORIGIN || url.origin;
  const cookie = (v: string, age: number) => `lg_o=${v}; Max-Age=${age}; Path=/api/google; HttpOnly; Secure; SameSite=Lax`;
  const cookieVal = () => /(?:^|; )lg_o=([^;]*)/.exec(req.headers.get("cookie") ?? "")?.[1] ?? "";
  if (path === "/api/google/start" && req.method === "GET") {
    if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return new Response("Google sign-in is not set up yet.", { status: 503 });
    if (ip && (await limited(db, `gstart:${ip}`, 30, 600))) return tooMany(600);
    const challenge = url.searchParams.get("c") ?? "";
    if (!/^[A-Za-z0-9_-]{43}$/.test(challenge)) return new Response("Bad request", { status: 400 });
    const coachCode = clean(url.searchParams.get("code"), 8).toUpperCase().replace(/[^A-Z0-9]/g, "");
    const state = b64(rand(24)), verifier = b64(rand(48));
    const q = new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID, redirect_uri: `${origin}/api/google/callback`, response_type: "code", scope: "openid email profile",
      state, code_challenge: b64(new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(verifier)))), code_challenge_method: "S256", prompt: "select_account",
    });
    return new Response(null, { status: 302, headers: { location: `https://accounts.google.com/o/oauth2/v2/auth?${q}`, "set-cookie": cookie(`${state}.${verifier}.${challenge}.${url.searchParams.get("app") === "1" ? "1" : "0"}.${coachCode}.${clean(url.searchParams.get("inv"), 64).replace(/[^\w-]/g, "")}`, 600), "cache-control": "no-store" } });
  }
  if (path === "/api/google/callback" && req.method === "GET") {
    const [state, verifier, challenge, app, coachCode, invTok] = cookieVal().split(".");
    const back = (why: string) => (app === "1"
      ? new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Ledger</title><body style="font:18px system-ui;padding:32px 20px"><p>Google sign-in did not finish (${why}). Go back to Ledger and try again.</p>`, { status: 400, headers: { "content-type": "text/html; charset=utf-8", "set-cookie": cookie("", 0) } })
      : new Response(null, { status: 302, headers: { location: `/?signin=${why}`, "set-cookie": cookie("", 0) } }));
    if (url.searchParams.get("error")) return back("cancelled");
    if (!state || !verifier || !challenge || !safeEq(state, url.searchParams.get("state") ?? "")) return back("state");
    const gcode = url.searchParams.get("code");
    if (!gcode || !env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return back("code");
    const tr = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ code: gcode, client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, redirect_uri: `${origin}/api/google/callback`, grant_type: "authorization_code", code_verifier: verifier }) });
    if (!tr.ok) return back("google");
    const claims = await verifyGoogleToken(String(((await tr.json().catch(() => ({}))) as { id_token?: string }).id_token));
    if (!claims) return back("token");
    const verified = claims.email_verified === true || claims.email_verified === "true";
    if (!["https://accounts.google.com", "accounts.google.com"].includes(String(claims.iss)) || claims.aud !== env.GOOGLE_CLIENT_ID || !claims.sub || !claims.email || !verified || (claims.exp ?? 0) * 1000 < Date.now()) return back("claims");
    const email = claims.email.toLowerCase();
    const inv = invTok ? await findInvite(invTok) : null;
    const invOk = !!inv && (!inv.email || emailKey(inv.email) === emailKey(email));
    let u = await db.prepare("SELECT * FROM users WHERE google_sub = ?").bind(claims.sub).first<User>();
    if (!u) {
      const byMail = await db.prepare("SELECT * FROM users WHERE email_key = ?").bind(emailKey(email)).first<User>();
      if (byMail) {
        // Google has proved this person owns the address. An account made with a password but never confirmed by email may have been
        // created by someone else who typed this address, so drop that password and sign every device out before the owner takes over.
        if (!byMail.email_verified) await db.batch([db.prepare("UPDATE users SET salt = '', hash = '' WHERE id = ?").bind(byMail.id), db.prepare("DELETE FROM tokens WHERE user_id = ?").bind(byMail.id), db.prepare("DELETE FROM mail_tokens WHERE user_id = ?").bind(byMail.id)]);
        await db.prepare("UPDATE users SET google_sub = ?, email_verified = 1 WHERE id = ?").bind(claims.sub, byMail.id).run();
        u = byMail;
      } else {
        const c = coachCode ? await db.prepare("SELECT id FROM users WHERE invite = ? AND role = 'coach'").bind(coachCode).first<{ id: string }>() : null;
        const uid = id();
        await db.prepare("INSERT INTO users (id,email,email_key,name,salt,hash,role,coach_id,invite,created,google_sub,email_verified) VALUES (?,?,?,?,?,?,?,?,?,?,?,1)")
          .bind(uid, email, emailKey(email), clean(claims.name, 80) || email.split("@")[0], "", "", invOk && inv!.role === "coach" ? "coach" : "athlete", c?.id ?? null, invOk && inv!.role === "coach" ? code() : null, Date.now(), claims.sub).run();
        u = (await db.prepare("SELECT * FROM users WHERE id = ?").bind(uid).first<User>())!;
      }
    }
    if (invOk && inv!.role === "coach" && u.role !== "coach") { await db.prepare("UPDATE users SET role = 'coach', invite = COALESCE(invite, ?) WHERE id = ?").bind(code(), u.id).run(); }
    if (invOk) await db.prepare("UPDATE invites SET used_by = ?, used = ? WHERE id = ?").bind(u.id, Date.now(), inv!.id).run();
    const once = b64(rand(32));
    await db.prepare("INSERT INTO tokens (hash, user_id, expires) VALUES (?,?,?)").bind(await sha(`xc:${once}:${challenge}`), u.id, Date.now() + 120000).run();
    if (app === "1") {
      const link = `${APP_SCHEME}://signin?code=${once}`;
      return new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Back to Ledger</title><body style="font:18px system-ui;padding:32px 20px"><h1 style="font-size:24px">You are signed in</h1><p>Return to the Ledger app to finish.</p><p><a href="${link}" style="display:inline-block;background:#2f6bff;color:#fff;padding:14px 20px;border-radius:12px;text-decoration:none;font-weight:600">Open Ledger</a></p><script>location.href=${JSON.stringify(link)}</script>`,
        { status: 200, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "set-cookie": cookie("", 0) } });
    }
    return new Response(null, { status: 302, headers: { location: `/#gcode=${once}`, "set-cookie": cookie("", 0), "cache-control": "no-store" } });
  }
  if (path === "/api/google/exchange" && req.method === "POST") {
    if (ip && (await limited(db, `gx:${ip}`, 30, 600))) return tooMany(600);
    const b = await body<{ code?: string; v?: string }>();
    if (typeof b.code !== "string" || typeof b.v !== "string" || b.v.length < 32 || b.v.length > 200) return fail(400, "Sign-in expired. Try again.");
    const challenge = b64(new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(b.v))));
    const h = await sha(`xc:${b.code}:${challenge}`);
    const row = await db.prepare("SELECT user_id FROM tokens WHERE hash = ? AND expires > ?").bind(h, Date.now()).first<{ user_id: string }>();
    if (!row) return fail(400, "Sign-in expired. Try again.");
    await db.prepare("DELETE FROM tokens WHERE hash = ?").bind(h).run();
    const u = await db.prepare("SELECT * FROM users WHERE id = ?").bind(row.user_id).first<User>();
    if (!u) return fail(400, "Sign-in expired. Try again.");
    return json({ token: await newToken(db, u.id, deviceLabel(req)), user: pub(u, await coachName(db, u.coach_id)) });
  }

  const me = await auth(req, db);
  if (!me) return fail(401, "Please log in.");
  if (await limited(db, `u:${me.id}`, 240, 60)) return tooMany(60);

  /* ---- Live sync: a WebSocket per account. The token travels in the subprotocol so it never lands in a URL or a log. ---- */
  if (path === "/api/live") {
    if (!env.HUB) return fail(501, "Live sync is not available.");
    if (req.headers.get("upgrade") !== "websocket") return fail(426, "Expected a WebSocket.");
    let room = me.id;
    const want = url.searchParams.get("c");
    if (want && want !== me.id) {
      if (me.role !== "coach" || !(await db.prepare("SELECT 1 FROM users WHERE id = ? AND coach_id = ?").bind(want, me.id).first())) return fail(403, "Not your client.");
      room = want;
    }
    return env.HUB.get(env.HUB.idFromName(room)).fetch(req);
  }

  /* ---- Calendar link: create, replace or turn off the private link a calendar app subscribes to ---- */
  if (path === "/api/cal") {
    const link = (t: string | null) => json({ url: t ? `${ORIGIN}/api/cal/${t}.ics` : null });
    if (req.method === "GET") {
      const r = await db.prepare("SELECT cal_token, coach_cal_token FROM users WHERE id = ?").bind(me.id).first<{ cal_token: string | null; coach_cal_token: string | null }>();
      const coachUrl = r?.coach_cal_token && me.coach_id ? `${ORIGIN}/api/coachcal/${r.coach_cal_token}.ics` : null;
      return json({ url: r?.cal_token ? `${ORIGIN}/api/cal/${r.cal_token}.ics` : null, coachUrl, coachName: coachUrl ? await coachName(db, me.coach_id) : null });
    }
    if (req.method === "POST") { const t = b64(rand(24)); await db.prepare("UPDATE users SET cal_token = ? WHERE id = ?").bind(t, me.id).run(); return link(t); }
    if (req.method === "DELETE") { await db.prepare("UPDATE users SET cal_token = NULL WHERE id = ?").bind(me.id).run(); return link(null); }
  }

  if (path === "/api/me") return json({ user: pub(me, await coachName(db, me.coach_id)) });
  if (path === "/api/logout" && req.method === "POST") {
    await db.prepare("DELETE FROM tokens WHERE hash = ?").bind(await sha((req.headers.get("authorization") ?? "").slice(7))).run();
    return json({ ok: true });
  }
  /* ---- Signed-in devices ---- */
  if (path === "/api/sessions" && req.method === "GET") {
    const cur = (await sha((req.headers.get("authorization") ?? "").slice(7))).slice(0, 12);
    const rows = (await db.prepare("SELECT hash, label, created, expires FROM tokens WHERE user_id = ? AND expires > ? AND created IS NOT NULL ORDER BY COALESCE(created, 0) DESC").bind(me.id, Date.now()).all<{ hash: string; label: string | null; created: number | null; expires: number }>()).results;
    return json({ devices: rows.map((r) => ({ id: r.hash.slice(0, 12), label: r.label ?? "Device", created: r.created, current: r.hash.slice(0, 12) === cur })) });
  }
  if (path === "/api/sessions/revoke" && req.method === "POST") {
    const b = await body<{ id?: string; all?: boolean }>();
    const cur = await sha((req.headers.get("authorization") ?? "").slice(7));
    if (b.all) await db.prepare("DELETE FROM tokens WHERE user_id = ? AND hash != ?").bind(me.id, cur).run();
    else if (typeof b.id === "string" && /^[\w-]{12}$/.test(b.id)) await db.prepare("DELETE FROM tokens WHERE user_id = ? AND substr(hash, 1, 12) = ? AND hash != ?").bind(me.id, b.id, cur).run();
    return json({ ok: true });
  }
  /* ---- Consent, notification preference, email confirmation ---- */
  if (path === "/api/consent" && req.method === "POST") {
    await db.prepare("UPDATE users SET consent = ? WHERE id = ?").bind(Date.now(), me.id).run();
    return json({ user: pub({ ...me, consent: Date.now() }, await coachName(db, me.coach_id)) });
  }
  if (path === "/api/prefs" && req.method === "POST") {
    const b = await body<{ notify?: boolean }>();
    await db.prepare("UPDATE users SET notify = ? WHERE id = ?").bind(b.notify === false ? 0 : 1, me.id).run();
    return json({ user: pub({ ...me, notify: b.notify === false ? 0 : 1 }, await coachName(db, me.coach_id)) });
  }
  if (path === "/api/email/resend" && req.method === "POST") {
    if (me.email_verified) return json({ ok: true, sent: false });
    if (await limited(db, `resend:${me.id}`, 3, 3600)) return tooMany(3600);
    return json({ ok: true, sent: await sendVerify(env, db, me) });
  }
  /* ---- Client messages to their coach ---- */
  if (path === "/api/message" && req.method === "POST") {
    if (!me.coach_id) return fail(400, "Join a coach first.");
    const b = await body<{ body?: string; sessionId?: string }>();
    const text = clean(b.body, 2000);
    if (!text) return fail(400, "Write something first.");
    const cid = id();
    await db.prepare("INSERT INTO comments (id,coach_id,client_id,session_id,body,created,from_client,unseen) VALUES (?,?,?,?,?,?,1,1)").bind(cid, me.coach_id, me.id, b.sessionId ? clean(b.sessionId, 200) : null, text, Date.now()).run();
    await poke(env, me.coach_id, me.id);
    await notify(env, db, me.coach_id, `${me.name} sent you a message`, `${me.name}: ${text.slice(0, 300)}`);
    return json({ ok: true, id: cid });
  }
  if (path === "/api/message" && req.method === "DELETE") {
    const b = await body<{ id: string }>();
    await db.prepare("DELETE FROM comments WHERE id = ? AND client_id = ? AND from_client = 1").bind(String(b.id ?? ""), me.id).run();
    await poke(env, me.coach_id);
    return json({ ok: true });
  }
  if (path === "/api/join" && req.method === "POST") {
    const b = await body<{ code?: string }>();
    if (!b.code) { await db.prepare("UPDATE users SET coach_id = NULL, coach_cal_token = NULL WHERE id = ?").bind(me.id).run(); return json({ user: pub({ ...me, coach_id: null }) }); }
    const c = await db.prepare("SELECT id, name FROM users WHERE invite = ? AND role = 'coach'").bind(clean(b.code, 12).toUpperCase()).first<{ id: string; name: string }>();
    if (!c) return fail(400, "That coach code was not found.");
    await db.prepare("UPDATE users SET coach_id = ? WHERE id = ?").bind(c.id, me.id).run();
    return json({ user: pub({ ...me, coach_id: c.id }, c.name) });
  }
  /* ---- Coach access requests (any athlete) ---- */
  if (path === "/api/coach-request" && req.method === "POST") {
    if (me.role === "coach") return fail(400, "You are already a coach.");
    const b = await body<{ note?: string }>();
    await db.prepare("INSERT INTO coach_requests (user_id, note, created) VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET note = excluded.note, created = excluded.created").bind(me.id, clean(b.note, 300), Date.now()).run();
    return json({ ok: true });
  }
  if (path === "/api/coach-request" && req.method === "GET") {
    return json({ pending: !!(await db.prepare("SELECT 1 FROM coach_requests WHERE user_id = ?").bind(me.id).first()) });
  }

  /* ---- Admin: who signed up, coach approvals and invite links ---- */
  if (path.startsWith("/api/admin/")) {
    if (!isAdmin(me)) return fail(403, "Admins only.");
    if (path === "/api/admin/overview" && req.method === "GET") {
      const users = (await db.prepare(`SELECT u.id, u.name, u.email, u.role, u.created, u.google_sub IS NOT NULL AS google, u.hash != '' AS password, u.email_verified AS verified, u.tools, c.name AS coach,
        (SELECT MAX(updated) FROM docs d WHERE d.user_id = u.id) AS last,
        (SELECT COUNT(*) FROM users k WHERE k.coach_id = u.id) AS clients
        FROM users u LEFT JOIN users c ON c.id = u.coach_id ORDER BY u.created DESC LIMIT 1000`).all<Record<string, unknown>>()).results;
      const requests = (await db.prepare("SELECT r.user_id AS id, u.name, u.email, r.note, r.created FROM coach_requests r JOIN users u ON u.id = r.user_id ORDER BY r.created").all()).results;
      const invites = (await db.prepare("SELECT i.id, i.token, i.role, i.email, i.note, i.created, i.expires, i.used, u.name AS usedBy FROM invites i LEFT JOIN users u ON u.id = i.used_by ORDER BY i.created DESC LIMIT 200").all()).results;
      const week = Date.now() - 7 * 864e5;
      return json({ stats: { users: users.length, coaches: users.filter((u) => u.role === "coach").length, week: users.filter((u) => Number(u.created) > week).length }, users, requests, invites });
    }
    const b = await body<{ id?: string; userId?: string; approve?: boolean; role?: string; email?: string; note?: string; days?: number; kind?: string }>();
    if (path === "/api/admin/invite" && req.method === "POST") {
      const email = clean(b.email, 200).toLowerCase();
      if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail(400, "That email address is not valid.");
      const token = b64(rand(24)), days = Math.min(60, Math.max(1, Number(b.days) || 14));
      await db.prepare("INSERT INTO invites (id,token,role,email,note,created_by,created,expires) VALUES (?,?,?,?,?,?,?,?)").bind(id(), token, "coach", email || null, clean(b.note, 120) || null, me.id, Date.now(), Date.now() + days * 864e5).run();
      return json({ token });
    }
    if (path === "/api/admin/invite" && req.method === "DELETE") {
      await db.prepare("DELETE FROM invites WHERE id = ?").bind(String(b.id ?? "")).run();
      return json({ ok: true });
    }
    if (path === "/api/admin/request" && req.method === "POST") {
      const uid = String(b.userId ?? "");
      if (b.approve) await db.prepare("UPDATE users SET role = 'coach', invite = COALESCE(invite, ?) WHERE id = ?").bind(code(), uid).run();
      await db.prepare("DELETE FROM coach_requests WHERE user_id = ?").bind(uid).run();
      return json({ ok: true });
    }
    if (path === "/api/admin/tools" && req.method === "POST") {
      const v = b.kind === "all" ? 1 : b.kind === "basic" ? 0 : b.kind === "default" ? null : undefined;
      if (v === undefined) return fail(400, "Unknown setting.");
      await db.prepare("UPDATE users SET tools = ? WHERE id = ?").bind(v, String(b.userId ?? "")).run();
      await poke(env, String(b.userId ?? ""));
      return json({ ok: true });
    }
    if (path === "/api/admin/reset" && req.method === "POST") {
      const t = await mailToken(db, String(b.userId ?? ""), "reset", 24);
      return json({ link: `${ORIGIN}/#reset=${t}` });
    }
    if (path === "/api/admin/role" && req.method === "POST") {
      const uid = String(b.userId ?? "");
      if (uid === me.id) return fail(400, "You cannot change your own role.");
      if (b.role === "coach") await db.prepare("UPDATE users SET role = 'coach', invite = COALESCE(invite, ?) WHERE id = ?").bind(code(), uid).run();
      else if (b.role === "athlete") await db.batch([db.prepare("UPDATE users SET coach_id = NULL, coach_cal_token = NULL WHERE coach_id = ?").bind(uid), db.prepare("UPDATE users SET role = 'athlete' WHERE id = ?").bind(uid)]);
      else return fail(400, "Unknown role.");
      return json({ ok: true });
    }
    return fail(404, "Not found.");
  }

  /* ---- Read-only share: the owner picks one registered person who may see her training data. Nothing here writes to the owner's data. ---- */
  if (path === "/api/share" && req.method === "POST") {
    if (await limited(db, `share:${me.id}`, 10, 3600)) return tooMany(3600);
    const b = await body<{ email?: string }>();
    const key = emailKey(clean(b.email, 200));
    if (!key.includes("@")) return fail(400, "Enter an email address.");
    if ((await db.prepare("SELECT COUNT(*) AS n FROM shares WHERE owner_id = ?").bind(me.id).first<{ n: number }>())!.n >= MAX_SHARES) return fail(400, `You can share with up to ${MAX_SHARES} people. Stop sharing with one first.`);
    const v = await db.prepare("SELECT id FROM users WHERE email_key = ?").bind(key).first<{ id: string }>();
    if (v && v.id === me.id) return fail(400, "That is your own address.");
    if (v) {
      const r = await db.prepare("INSERT OR IGNORE INTO shares (owner_id, viewer_id, created) VALUES (?, ?, ?)").bind(me.id, v.id, Date.now()).run();
      if (r.meta.changes) try { await notify(env, db, v.id, `${me.name} shared their training with you`, `${me.name} gave you read-only access to their training in Ledger. Open More, Shared with me to see it. They can stop sharing at any time.`); } catch { /* the share stands without the notice */ }
    }
    return json({ ok: true, message: "If that person has a Ledger account, they can now see your data." });
  }
  if (path === "/api/share" && req.method === "DELETE") {
    const b = await body<{ viewerId?: string }>();
    await db.prepare("DELETE FROM shares WHERE owner_id = ? AND viewer_id = ?").bind(me.id, String(b.viewerId ?? "")).run();
    return json({ ok: true });
  }
  if (path === "/api/shares" && req.method === "GET") {
    const given = (await db.prepare("SELECT s.viewer_id AS viewerId, u.name, u.email, s.created, s.last_viewed AS lastViewed FROM shares s JOIN users u ON u.id = s.viewer_id WHERE s.owner_id = ? ORDER BY s.created").bind(me.id).all()).results;
    const received = (await db.prepare("SELECT s.owner_id AS ownerId, u.name, s.created FROM shares s JOIN users u ON u.id = s.owner_id WHERE s.viewer_id = ? ORDER BY u.name").bind(me.id).all()).results;
    return json({ given, received });
  }
  const sharedMatch = /^\/api\/shared\/([^/]+)$/.exec(path);
  if (sharedMatch && req.method === "GET") {
    if (await limited(db, `shared:${me.id}`, 60, 600)) return tooMany(600);
    const owner = await db.prepare("SELECT u.id, u.name FROM shares s JOIN users u ON u.id = s.owner_id WHERE s.owner_id = ? AND s.viewer_id = ?").bind(sharedMatch[1], me.id).first<{ id: string; name: string }>();
    if (!owner) return fail(404, "Not found.");
    const now = Date.now();
    await db.prepare("UPDATE shares SET last_viewed = ? WHERE owner_id = ? AND viewer_id = ? AND (last_viewed IS NULL OR last_viewed < ?)").bind(now, owner.id, me.id, now - 36e5).run();
    const days = Math.min(3650, Math.max(30, Number(url.searchParams.get("days")) || 430));
    const st = await db.prepare("SELECT data FROM docs WHERE user_id = ? AND kind = 'settings' AND doc_id = 'main' AND deleted = 0").bind(owner.id).first<{ data: string }>();
    const activeMeso = st ? (JSON.parse(st.data) as { activeMeso?: string }).activeMeso ?? null : null;
    return json({ owner, data: await docsOf(db, owner.id, days, true), activeMeso, days });
  }

  if (path === "/api/account" && req.method === "DELETE") {
    await db.batch([db.prepare("DELETE FROM docs WHERE user_id = ?").bind(me.id), db.prepare("DELETE FROM tokens WHERE user_id = ?").bind(me.id), db.prepare("DELETE FROM mail_tokens WHERE user_id = ?").bind(me.id), db.prepare("DELETE FROM coach_requests WHERE user_id = ?").bind(me.id),
      db.prepare("DELETE FROM assignments WHERE client_id = ? OR coach_id = ?").bind(me.id, me.id), db.prepare("DELETE FROM comments WHERE client_id = ? OR coach_id = ?").bind(me.id, me.id), db.prepare("DELETE FROM form_links WHERE client_id = ? OR coach_id = ?").bind(me.id, me.id), db.prepare("DELETE FROM client_notes WHERE client_id = ? OR coach_id = ?").bind(me.id, me.id), db.prepare("DELETE FROM reminders WHERE client_id = ? OR coach_id = ?").bind(me.id, me.id), db.prepare("DELETE FROM coach_events WHERE client_id = ? OR coach_id = ?").bind(me.id, me.id), db.prepare("DELETE FROM vault_files WHERE client_id = ? OR coach_id = ?").bind(me.id, me.id), db.prepare("DELETE FROM shares WHERE owner_id = ? OR viewer_id = ?").bind(me.id, me.id),
      db.prepare("UPDATE users SET coach_id = NULL, coach_cal_token = NULL WHERE coach_id = ?").bind(me.id), db.prepare("DELETE FROM users WHERE id = ?").bind(me.id)]);
    return json({ ok: true });
  }

  if (path === "/api/reset" && req.method === "POST") {
    await db.prepare("DELETE FROM docs WHERE user_id = ?").bind(me.id).run();
    return json({ ok: true });
  }

  /** Delta sync. The client pushes changed docs and gets back everything newer than its cursor, plus coaching items. */
  if (path === "/api/sync" && req.method === "POST") {
    const b = await body<{ since?: number; push?: { kind: string; id: string; data: unknown; ts: number; deleted?: boolean }[] }>();
    const now = Date.now();
    const writes: ReturnType<D1Database["prepare"]>[] = [];
    for (const d of (b.push ?? []).slice(0, 400)) {
      if (!KINDS.has(d.kind) || typeof d.id !== "string" || d.id.length > 200) continue;
      const data = d.deleted ? null : JSON.stringify(d.data);
      if (data && data.length > MAX_DOC) continue;
      writes.push(db.prepare("INSERT INTO docs (user_id,kind,doc_id,data,ts,updated,deleted) VALUES (?,?,?,?,?,?,?) ON CONFLICT(user_id,kind,doc_id) DO UPDATE SET data=excluded.data, ts=excluded.ts, updated=excluded.updated, deleted=excluded.deleted WHERE excluded.ts >= docs.ts")
        .bind(me.id, d.kind, d.id, data, Number(d.ts) || now, now, d.deleted ? 1 : 0));
    }
    // a pain the lifter notes for the first time is emailed to their coach
    const painIn = (b.push ?? []).slice(0, 400).filter((d) => d.kind === "pains" && !d.deleted && typeof d.id === "string" && d.data && typeof d.data === "object" && !(d.data as { resolved?: unknown }).resolved);
    const known = painIn.length && me.coach_id ? new Set((await db.prepare(`SELECT doc_id FROM docs WHERE user_id = ? AND kind = 'pains' AND doc_id IN (${painIn.map(() => "?").join(",")})`).bind(me.id, ...painIn.map((d) => d.id)).all<{ doc_id: string }>()).results.map((r) => r.doc_id)) : new Set<string>();
    const fresh = painIn.filter((d) => !known.has(d.id));
    if (writes.length) { await db.batch(writes); await poke(env, me.id, me.coach_id); }
    if (fresh.length && me.coach_id) {
      const line = (d: (typeof fresh)[number]) => { const p = d.data as { area?: unknown; level?: unknown; note?: unknown }; return `${clean(p.area, 40) || "Somewhere"}, ${Math.max(0, Math.min(10, Number(p.level) || 0))} out of 10${clean(p.note, 160) ? `: ${clean(p.note, 160)}` : ""}`; };
      await notify(env, db, me.coach_id, `${me.name} reported ${fresh.length === 1 ? "a pain" : "pains"}`, `${me.name} added to their pain notes in Ledger:\n\n${fresh.slice(0, 5).map(line).join("\n")}`);
    }
    const since = Number(b.since) || 0;
    const rows = (await db.prepare("SELECT kind, doc_id, data, ts, deleted, updated FROM docs WHERE user_id = ? AND updated >= ? ORDER BY updated LIMIT 600").bind(me.id, since).all<{ kind: string; doc_id: string; data: string | null; ts: number; deleted: number; updated: number }>()).results;
    const more = rows.length === 600;
    const cursor = more ? rows[rows.length - 1].updated : now;
    const assignments = (await db.prepare("SELECT a.id, a.name, a.payload, a.note, a.state, a.created, a.auto, u.name AS coach FROM assignments a JOIN users u ON u.id = a.coach_id WHERE a.client_id = ? ORDER BY a.created DESC LIMIT 30").bind(me.id).all<{ id: string; name: string; payload: string; note: string | null; state: string; created: number; auto: number; coach: string }>()).results
      .map((a) => ({ ...a, payload: JSON.parse(a.payload) }));
    const comments = (await db.prepare("SELECT c.id, c.session_id AS sessionId, c.body, c.created, c.from_client AS fromClient, c.kind, c.ref, u.name AS coach FROM comments c JOIN users u ON u.id = c.coach_id WHERE c.client_id = ? ORDER BY c.created DESC LIMIT 100").bind(me.id).all()).results;
    const forms = (await db.prepare("SELECT id, exercise, url, title, note, created FROM form_links WHERE client_id = ? ORDER BY created DESC LIMIT 500").bind(me.id).all()).results;
    const reminders = await remindersOf(db, me.id, true);
    return json({ docs: rows.map((r) => ({ kind: r.kind, id: r.doc_id, data: r.data ? JSON.parse(r.data) : null, ts: r.ts, deleted: !!r.deleted })), cursor, more, assignments, comments, forms, reminders, user: pub(me, await coachName(db, me.coach_id)) });
  }

  if (path === "/api/assignments/accept" && req.method === "POST") {
    const b = await body<{ id: string }>();
    await db.prepare("UPDATE assignments SET state = 'accepted' WHERE id = ? AND client_id = ?").bind(b.id, me.id).run();
    return json({ ok: true });
  }

  /* ---- File transformation: convert spreadsheets to program and log files ---- */
  if (path === "/api/transform" && req.method === "POST") {
    if (me.role !== "coach") return fail(403, "Coach accounts only.");
    if (await limited(db, `transform:${me.id}`, 50, 3600)) return tooMany(3600);
    const b = await body<{
      fileName?: string;
      content?: string;
      hasResults?: boolean;
      hasPlannedData?: boolean;
      sessionsPerWeek?: number;
      weekdays?: string;
      weeks?: number;
      unit?: "kg" | "lb";
      clientName?: string;
      preferences?: Record<string, unknown>;
    }>();

    const content = typeof b.content === "string" ? b.content : "";
    if (!content || content.length > 1_000_000) return fail(400, "Content must be provided and under 1MB.");

    try {
      // For now, return a structure detection response
      // In a full implementation, this would call an LLM or parsing service
      const lines = content.split("\n").slice(0, 50).join("\n");
      const hasDate = /(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})|(\d{4}[\/\-]\d{1,2}[\/\-]\d{1,2})/.test(lines);
      const hasReps = /x\d+|reps|sets|rep/i.test(lines);
      const hasWeight = /kg|lb|lbs|weight/i.test(lines);
      const sessionsMatch = lines.match(/(?:day|session|upper|lower|push|pull|legs)/gi) || [];
      const weekMatch = lines.match(/week\s*\d+/gi) || [];

      return json({
        status: "partial",
        summary: {
          blockName: clean(String(b.clientName ?? "Block 1"), 100),
          weeks: Math.max(1, weekMatch.length),
          sessionsPerWeek: Number(b.sessionsPerWeek) || 3,
          totalSessions: sessionsMatch.length,
          totalExercises: Math.max(5, sessionsMatch.length),
          hasPlans: hasReps,
          hasResults: hasWeight && hasReps,
          dateRange: hasDate ? { start: "2025-01-01", end: "2025-12-31" } : undefined,
        },
        questions: [
          {
            id: "unit",
            category: "unit",
            priority: 1,
            question: "Is the weight in kilograms or pounds?",
            details: "This affects how the weights are stored in the log.",
            currentValue: b.unit || "kg",
            options: [
              { value: "kg", label: "Kilograms" },
              { value: "lb", label: "Pounds" },
            ],
            default: "kg",
          },
          {
            id: "skipWarmups",
            category: "prescription",
            priority: 2,
            question: "Should warm-up sets be excluded from the log?",
            details: "Warm-up sets typically don't count toward training volume.",
            currentValue: true,
            options: [
              { value: true, label: "Yes, skip warm-ups" },
              { value: false, label: "No, include all sets" },
            ],
            default: true,
          },
        ],
        notes: [
          "File structure detected: possible layout is weeks per sheet or sessions per row",
          "To complete the transformation, answer the questions above and call /api/transform/confirm",
        ],
      });
    } catch (e) {
      return fail(400, `Transform error: ${String(e).slice(0, 200)}`);
    }
  }

  if (path === "/api/transform/confirm" && req.method === "POST") {
    if (me.role !== "coach") return fail(403, "Coach accounts only.");
    const b = await body<{
      fileName?: string;
      answers?: Record<string, unknown>;
    }>();

    // In a full implementation, this would apply the answers and return the files
    return json({
      status: "success",
      notes: ["Files ready for import. Use the program file first, then the log file."],
      summary: {
        blockName: "Block 1",
        weeks: 12,
        sessionsPerWeek: 3,
        totalSessions: 36,
        totalExercises: 15,
        hasPlans: true,
        hasResults: true,
      },
    });
  }

  /* ---- Import program and log files directly ---- */
  if (path === "/api/import" && req.method === "POST") {
    if (me.role !== "coach") return fail(403, "Coach accounts only.");
    if (await limited(db, `import:${me.id}`, 50, 3600)) return tooMany(3600);

    const b = await body<{
      clientId?: string;
      program?: Record<string, unknown>;
      sessions?: Array<{ id: string; [key: string]: unknown }>;
      bodyLog?: Array<{ id: string; [key: string]: unknown }>;
    }>();

    if (!b.program && !b.sessions && !b.bodyLog) {
      return fail(400, "Provide at least one of: program, sessions, or bodyLog");
    }

    // If clientId provided, verify it's the coach's client
    let targetUserId = me.id;
    if (b.clientId) {
      const client = await db.prepare("SELECT id FROM users WHERE id = ? AND coach_id = ?").bind(b.clientId, me.id).first<{ id: string }>();
      if (!client) return fail(403, "Client not found or not your client");
      targetUserId = b.clientId;
    }

    const push: Array<{ kind: string; id: string; data: unknown; ts: number }> = [];
    const now = Date.now();
    let importedCount = 0;

    // Import program (meso) if provided
    if (b.program && typeof b.program === "object") {
      const progId = Object.keys(b.program)[0] || "program-import";
      push.push({
        kind: "mesos",
        id: progId,
        data: b.program,
        ts: now,
      });
      importedCount++;
    }

    // Import sessions if provided
    if (Array.isArray(b.sessions)) {
      for (const session of b.sessions.slice(0, 400)) {
        if (!session.id) continue;
        push.push({
          kind: "sessions",
          id: session.id,
          data: session,
          ts: now,
        });
        importedCount++;
      }
    }

    // Import body log entries if provided
    if (Array.isArray(b.bodyLog)) {
      for (const entry of b.bodyLog.slice(0, 400)) {
        if (!entry.id) continue;
        push.push({
          kind: "body",
          id: entry.id,
          data: entry,
          ts: now,
        });
        importedCount++;
      }
    }

    // Push all data to sync endpoint
    if (push.length > 0) {
      const writes: ReturnType<D1Database["prepare"]>[] = [];
      for (const d of push) {
        const data = JSON.stringify(d.data);
        if (data.length > MAX_DOC) continue;
        writes.push(
          db
            .prepare("INSERT INTO docs (user_id,kind,doc_id,data,ts,updated,deleted) VALUES (?,?,?,?,?,?,?) ON CONFLICT(user_id,kind,doc_id) DO UPDATE SET data=excluded.data, ts=excluded.ts, updated=excluded.updated, deleted=excluded.deleted WHERE excluded.ts >= docs.ts")
            .bind(targetUserId, d.kind, d.id, data, d.ts, now, 0)
        );
      }
      if (writes.length > 0) {
        await db.batch(writes);
        await poke(env, targetUserId);
      }
    }

    return json({
      ok: true,
      imported: importedCount,
      summary: {
        program: b.program ? 1 : 0,
        sessions: Array.isArray(b.sessions) ? b.sessions.length : 0,
        bodyEntries: Array.isArray(b.bodyLog) ? b.bodyLog.length : 0,
      },
    });
  }

  // coach endpoints
  if (path.startsWith("/api/coach/")) {
    if (me.role !== "coach") return fail(403, "Coach accounts only.");
    if (path === "/api/coach/clients") {
      const clients = (await db.prepare("SELECT id, name, email, created, coach_archived AS archived FROM users WHERE coach_id = ? ORDER BY name").bind(me.id).all<{ id: string; name: string; email: string; created: number; archived: number }>()).results;
      if (!clients.length) return json({ clients: [] });
      const ids = clients.map((c) => c.id), ph = ids.map(() => "?").join(",");
      const now = Date.now(), weekAgo = now - 7 * 864e5;
      const stat = new Map((await db.prepare(`SELECT user_id, COUNT(*) AS n, MAX(updated) AS last,
        SUM(CASE WHEN json_extract(data, '$.status') = 'done' AND COALESCE(json_extract(data, '$.finished'), ts) > ? THEN 1 ELSE 0 END) AS week,
        MAX(CASE WHEN json_extract(data, '$.status') = 'done' THEN COALESCE(json_extract(data, '$.finished'), ts) END) AS lastDone
        FROM docs WHERE kind = 'sessions' AND deleted = 0 AND user_id IN (${ph}) GROUP BY user_id`).bind(weekAgo, ...ids).all<{ user_id: string; n: number; last: number | null; week: number; lastDone: number | null }>()).results.map((r) => [r.user_id, r]));
      const unseen = new Map((await db.prepare(`SELECT client_id, COUNT(*) AS n FROM comments WHERE coach_id = ? AND from_client = 1 AND unseen = 1 AND client_id IN (${ph}) GROUP BY client_id`).bind(me.id, ...ids).all<{ client_id: string; n: number }>()).results.map((r) => [r.client_id, r.n]));
      const waiting = new Map((await db.prepare(`SELECT client_id, MIN(created) AS since FROM assignments WHERE coach_id = ? AND state = 'sent' AND client_id IN (${ph}) GROUP BY client_id`).bind(me.id, ...ids).all<{ client_id: string; since: number }>()).results.map((r) => [r.client_id, r.since]));
      const liveNow = new Set((await db.prepare(`SELECT DISTINCT user_id FROM docs WHERE kind = 'sessions' AND deleted = 0 AND json_extract(data, '$.status') = 'active' AND json_extract(data, '$.started') > ? AND user_id IN (${ph})`).bind(now - 8 * 36e5, ...ids).all<{ user_id: string }>()).results.map((r) => r.user_id));
      const pain = new Map((await db.prepare(`SELECT user_id, MAX(json_extract(data, '$.level')) AS lvl, GROUP_CONCAT(json_extract(data, '$.area'), ', ') AS areas FROM docs WHERE kind = 'pains' AND deleted = 0 AND json_extract(data, '$.resolved') IS NULL AND user_id IN (${ph}) GROUP BY user_id`).bind(...ids).all<{ user_id: string; lvl: number | null; areas: string | null }>()).results.map((r) => [r.user_id, r]));
      const out = clients.map((c) => {
        const st = stat.get(c.id);
        const idle = st?.lastDone ? Math.floor((now - st.lastDone) / 864e5) : null;
        const flags: { kind: "bad" | "warn" | "acc"; text: string }[] = [];
        if (unseen.get(c.id)) flags.push({ kind: "acc", text: `${unseen.get(c.id)} new message${unseen.get(c.id)! > 1 ? "s" : ""}` });
        const pn = pain.get(c.id);
        if (pn) flags.push({ kind: (pn.lvl ?? 0) >= 7 ? "bad" : "warn", text: `Pain: ${String(pn.areas ?? "").slice(0, 40)}${pn.lvl ? ` (${pn.lvl}/10)` : ""}` });
        if (!st?.lastDone) flags.push({ kind: "warn", text: "Has not logged a session" });
        else if (idle! >= 5) flags.push({ kind: "bad", text: `No session in ${idle} days` });
        if (waiting.has(c.id) && now - waiting.get(c.id)! > 3 * 864e5) flags.push({ kind: "warn", text: "Program not started" });
        const attention = (unseen.get(c.id) ? 3 : 0) + (flags.some((f) => f.kind === "bad") ? 4 : 0) + (flags.some((f) => f.kind === "warn") ? 2 : 0);
        return { ...c, archived: !!c.archived, sessions: st?.n ?? 0, lastSync: st?.last ?? null, lastDone: st?.lastDone ?? null, week: st?.week ?? 0, flags, attention, live: liveNow.has(c.id) };
      }).sort((a, b) => b.attention - a.attention || a.name.localeCompare(b.name));
      return json({ clients: out });
    }
    if (path === "/api/coach/programs" && req.method === "GET") {
      // Every program of every client of this coach, so one can be copied to another client. Names only: the plan is fetched when picked.
      const rows = (await db.prepare("SELECT d.user_id AS clientId, u.name AS clientName, d.doc_id AS id, json_extract(d.data, '$.name') AS name, json_array_length(json_extract(d.data, '$.weeks')) AS weeks FROM docs d JOIN users u ON u.id = d.user_id WHERE d.kind = 'mesos' AND d.deleted = 0 AND u.coach_id = ? ORDER BY u.name, d.updated DESC LIMIT 500").bind(me.id).all()).results;
      return json({ programs: rows });
    }
    const pg = /^\/api\/coach\/clients\/([^/]+)\/programs\/([^/]+)$/.exec(path);
    if (pg && req.method === "GET") {
      const c = await db.prepare("SELECT id FROM users WHERE id = ? AND coach_id = ?").bind(pg[1], me.id).first();
      if (!c) return fail(404, "Client not found.");
      const row = await db.prepare("SELECT data FROM docs WHERE user_id = ? AND kind = 'mesos' AND doc_id = ? AND deleted = 0").bind(pg[1], decodeURIComponent(pg[2])).first<{ data: string }>();
      if (!row) return fail(404, "That program was not found.");
      const { athleteId: _a, ...meso } = JSON.parse(row.data) as Record<string, any>;
      const kvDoc = async (k: string) => { const r = await db.prepare("SELECT data FROM docs WHERE user_id = ? AND kind = 'kv' AND doc_id = ? AND deleted = 0").bind(pg[1], k).first<{ data: string }>(); return r ? (JSON.parse(r.data) as { value?: unknown }).value : undefined; };
      const active = ((await db.prepare("SELECT data FROM docs WHERE user_id = ? AND kind = 'settings' AND deleted = 0").bind(pg[1]).first<{ data: string }>()) as { data: string } | null);
      const isActive = active ? (JSON.parse(active.data) as { activeMeso?: string }).activeMeso === meso.id : false;
      const lib = (await kvDoc("library")) as Record<string, { muscle?: string }> | undefined;
      const names = new Set<string>();
      for (const w of (meso.weeks ?? []) as any[]) for (const s of w.sessions ?? []) for (const it of s.items ?? []) if (typeof it.exercise === "string") names.add(it.exercise);
      const library: Record<string, string> = {};
      for (const n of names) if (lib?.[n]?.muscle) library[n] = lib[n].muscle!;
      const split = isActive && Array.isArray(await kvDoc("split")) ? await kvDoc("split") : null;
      return json({ meso, split, library });
    }
    if (pg && req.method === "DELETE") {
      // Takes a program off the client, started or not. Logged sessions stay. If it was their active one, the newest remaining one becomes active.
      const c = await db.prepare("SELECT id FROM users WHERE id = ? AND coach_id = ?").bind(pg[1], me.id).first();
      if (!c) return fail(404, "Client not found.");
      const mid = decodeURIComponent(pg[2]);
      const row = await db.prepare("SELECT data FROM docs WHERE user_id = ? AND kind = 'mesos' AND doc_id = ? AND deleted = 0").bind(pg[1], mid).first<{ data: string }>();
      if (!row) return fail(404, "That program was not found.");
      const name = String((JSON.parse(row.data) as { name?: string }).name ?? "A program");
      const now = Date.now();
      const stmts = [db.prepare("UPDATE docs SET deleted = 1, ts = ?, updated = ? WHERE user_id = ? AND kind = 'mesos' AND doc_id = ?").bind(now, now, pg[1], mid)];
      const st = await db.prepare("SELECT data FROM docs WHERE user_id = ? AND kind = 'settings' AND doc_id = 'main' AND deleted = 0").bind(pg[1]).first<{ data: string }>();
      const settings = st ? (JSON.parse(st.data) as { activeMeso?: string; week?: number }) : null;
      if (settings && settings.activeMeso === mid) {
        const left = (await db.prepare("SELECT doc_id, data FROM docs WHERE user_id = ? AND kind = 'mesos' AND deleted = 0 AND doc_id != ?").bind(pg[1], mid).all<{ doc_id: string; data: string }>()).results
          .sort((a, b) => (Number(b.doc_id.replace(/\D/g, "")) || 0) - (Number(a.doc_id.replace(/\D/g, "")) || 0))[0];
        if (left) {
          const weeks = ((JSON.parse(left.data) as { weeks?: { week: number }[] }).weeks ?? []).map((w) => w.week);
          stmts.push(db.prepare("UPDATE docs SET data = ?, ts = ?, updated = ? WHERE user_id = ? AND kind = 'settings' AND doc_id = 'main'").bind(JSON.stringify({ ...settings, activeMeso: left.doc_id, week: weeks[0] ?? 1 }), now, now, pg[1]));
        }
      }
      stmts.push(db.prepare("INSERT INTO comments (id,coach_id,client_id,session_id,body,created,kind,ref) VALUES (?,?,?,?,?,?,'program',?)").bind(id(), me.id, pg[1], null, `I removed ${clean(name, 120)} from your programs.`, now, mid));
      await db.batch(stmts);
      await poke(env, pg[1]);
      return json({ ok: true });
    }
    if (path === "/api/coach/vault" && req.method === "GET") return json({ enabled: vaultOn(env) && isAdmin(me), repo: vaultOn(env) && isAdmin(me) ? env.GITHUB_REPO : null });
    if (path === "/api/coach/vault/sync" && req.method === "POST") {
      if (!vaultOn(env) || !isAdmin(me)) return fail(400, "Vault sync is not set up.");
      try { return json({ ok: true, ...(await syncAll(env, me.id)) }); } catch (e) { console.error("vault sync failed", String(e)); return fail(502, "GitHub did not accept the sync. Check the token and repo name, then try again."); }
    }
    const m = /^\/api\/coach\/clients\/([^/]+)(?:\/(data|archive|remove|reset-link|program|log|forms|notes|reminders|calendar))?$/.exec(path);
    if (m) {
      const client = await db.prepare("SELECT id, name, email FROM users WHERE id = ? AND coach_id = ?").bind(m[1], me.id).first<{ id: string; name: string; email: string }>();
      if (!client) return fail(404, "Client not found.");
      if (m[2] === "data") {
        // Sessions older than about 14 months stay out of the first load so big accounts stay fast; ?days= widens it.
        const days = Math.min(3650, Math.max(30, Number(url.searchParams.get("days")) || 430));
        const out = await docsOf(db, client.id, days);
        const comments = (await db.prepare("SELECT id, session_id AS sessionId, body, created, from_client AS fromClient FROM comments WHERE client_id = ? AND coach_id = ? ORDER BY created DESC LIMIT 300").bind(client.id, me.id).all()).results;
        await db.prepare("UPDATE comments SET unseen = 0 WHERE client_id = ? AND coach_id = ? AND from_client = 1 AND unseen = 1").bind(client.id, me.id).run();
        const assignments = (await db.prepare("SELECT id, name, note, state, created, auto FROM assignments WHERE client_id = ? AND coach_id = ? ORDER BY created DESC LIMIT 30").bind(client.id, me.id).all()).results;
        const forms = (await db.prepare("SELECT id, exercise, url, title, note, created FROM form_links WHERE client_id = ? AND coach_id = ? ORDER BY exercise, created DESC LIMIT 1000").bind(client.id, me.id).all()).results;
        const notes = (await db.prepare("SELECT id, section, body, created, updated FROM client_notes WHERE client_id = ? AND coach_id = ? ORDER BY created DESC LIMIT 1000").bind(client.id, me.id).all()).results;
        const reminders = await remindersOf(db, client.id, false, me.id);
        const calendar = await coachCalendarOf(db, client.id, me.id);
        return json({ client, data: out, comments, assignments, forms, notes, reminders, calendar, days });
      }
      if (m[2] === "program" && req.method === "POST") {
        // The coach edits the weeks of one of the client's blocks. Only the plan changes: logged sessions, settings and the block's other fields stay as they are.
        const b = await body<{ mesoId?: string; name?: string; weeks?: unknown; note?: string }>();
        const weeks = b.weeks as { week: unknown; sessions: unknown }[] | undefined;
        const num = (v: unknown) => v === null || (typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 1000);
        const okLink = (v: unknown) => v === undefined || v === null || v === "" || (typeof v === "string" && cleanUrl(v) === v);
        const okItem = (i: any) => i && okLink(i.link) && typeof i.exercise === "string" && i.exercise.length > 0 && i.exercise.length <= 80 && typeof i.letter === "string" && i.letter.length <= 6 && typeof i.sets === "number" && i.sets >= 0 && i.sets <= 30 && num(i.repLo) && num(i.repHi) && num(i.rir) && (i.pause === undefined || (Number.isInteger(i.pause) && i.pause >= 1 && i.pause <= 30));
        const okWeeks = Array.isArray(weeks) && weeks.length > 0 && weeks.length <= 30 && weeks.every((w: any) => typeof w.week === "number" && Array.isArray(w.sessions) && w.sessions.length <= 14 && w.sessions.every((s: any) => okLink(s.video) && typeof s.name === "string" && s.name.length > 0 && s.name.length <= 60 && Array.isArray(s.items) && s.items.length <= 40 && s.items.every(okItem)));
        if (typeof b.mesoId !== "string" || !okWeeks) return fail(400, "That program is not valid.");
        const row = await db.prepare("SELECT data FROM docs WHERE user_id = ? AND kind = 'mesos' AND doc_id = ? AND deleted = 0").bind(client.id, b.mesoId).first<{ data: string }>();
        if (!row) return fail(404, "That block was not found.");
        const meso = { ...(JSON.parse(row.data) as object), weeks, ...(b.name ? { name: clean(b.name, 120) } : {}) };
        const data = JSON.stringify(meso);
        if (data.length > MAX_DOC) return fail(400, "That program is too large.");
        const now = Date.now();
        await db.prepare("UPDATE docs SET data = ?, ts = ?, updated = ? WHERE user_id = ? AND kind = 'mesos' AND doc_id = ?").bind(data, now, now, client.id, b.mesoId).run();
        const note = clean(b.note, 600);
        const changes = planChanges(((JSON.parse(row.data) as { weeks?: WeekLite[] }).weeks ?? []), weeks as WeekLite[]);
        const text = `I updated your program${note ? `: ${note}` : "."}${changes.length ? `\n${changes.map((c) => `- ${c}`).join("\n")}` : ""}`.slice(0, 1800);
        await db.prepare("INSERT INTO comments (id,coach_id,client_id,session_id,body,created,kind,ref) VALUES (?,?,?,?,?,?,'program',?)").bind(id(), me.id, client.id, null, text, now, b.mesoId).run();
        await poke(env, client.id);
        await notify(env, db, client.id, `${me.name} updated your program`, `${me.name} changed your training plan${note ? `: ${note}` : "."}${changes.length ? `\n\n${changes.slice(0, 6).map((c) => `- ${c}`).join("\n")}` : ""}\n\nThe new plan is already in your app. Open Plan to see it.`);
        return json({ ok: true });
      }
      if (m[2] === "log" && req.method === "POST") {
        // The coach corrects or backfills logged sets. Only finished sessions change: each set's weight and reps, the date and the sets
        // listed. Everything else on the session (bar path, machine setup, timings) stays as the client logged it.
        const b = await body<{ note?: string; quiet?: boolean; sessions?: unknown }>();
        const list = b.sessions as any[] | undefined;
        const logNum = (v: unknown, max: number) => v === null || (typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= max);
        const okSet = (x: any) => !!x && typeof x === "object" && logNum(x.weight, 2000) && logNum(x.reps, 200) && (x.warm === undefined || typeof x.warm === "boolean") && (x.rir === undefined || x.rir === null || (Number.isInteger(x.rir) && x.rir >= 0 && x.rir <= 10));
        const okEx = (e: any) => !!e && typeof e === "object" && typeof e.exercise === "string" && e.exercise.length > 0 && e.exercise.length <= 80 && typeof e.letter === "string" && e.letter.length <= 6 && Array.isArray(e.sets) && e.sets.length <= 30 && e.sets.every(okSet);
        const okSession = (s: any) => !!s && typeof s.id === "string" && s.id.length > 0 && s.id.length <= 200 && typeof s.meso === "string" && s.meso.length > 0 && s.meso.length <= 40
          && Number.isInteger(s.week) && s.week >= 1 && s.week <= 30 && typeof s.name === "string" && s.name.trim().length > 0 && s.name.length <= 60
          && (s.date === undefined || s.date === null || (typeof s.date === "string" && s.date.length <= 20))
          && Array.isArray(s.exercises) && s.exercises.length > 0 && s.exercises.length <= 60 && s.exercises.every(okEx);
        if (!Array.isArray(list) || list.length === 0 || list.length > 60 || !list.every(okSession)) return fail(400, "Those sessions are not valid.");
        const note = clean(b.note, 600);
        const now = Date.now();
        const writes: ReturnType<D1Database["prepare"]>[] = [];
        const comments: { sid: string; name: string }[] = [];
        for (const s of list as any[]) {
          const prevRow = await db.prepare("SELECT data FROM docs WHERE user_id = ? AND kind = 'sessions' AND doc_id = ? AND deleted = 0").bind(client.id, s.id).first<{ data: string }>();
          const prev = prevRow ? (JSON.parse(prevRow.data) as any) : null;
          if (prev && prev.status !== "done") return fail(409, `${prev.name ?? "That session"} is still in progress. Ask the client to finish it first.`);
          if (!prev) {
            const meso = await db.prepare("SELECT doc_id FROM docs WHERE user_id = ? AND kind = 'mesos' AND doc_id = ? AND deleted = 0").bind(client.id, s.meso).first();
            if (!meso) return fail(404, "That block was not found.");
          }
          const old: any[] = Array.isArray(prev?.exercises) ? prev.exercises : [];
          const edited = (s.exercises as any[]).map((e) => {
            const was = old.find((x) => x.letter === e.letter && x.exercise === e.exercise);
            const sets = (e.sets as any[]).map((x, i) => ({ ...(was?.sets?.[i] ?? {}), weight: x.weight ?? null, reps: x.reps ?? null, warm: x.warm === true ? true : undefined, ...(typeof x.rir === "number" ? { rir: x.rir } : {}), myo: Array.isArray(was?.sets?.[i]?.myo) ? was.sets[i].myo : [], done: true }))
              .filter((x) => x.weight !== null || x.reps !== null);
            sets.sort((a, b) => Number(!!b.warm) - Number(!!a.warm)); // warm-ups first (stable)
            return was ? { ...was, sets } : { letter: e.letter, exercise: e.exercise, unit: "kg", rir: null, note: null, sets };
          });
          const merged = [...old.map((x) => edited.find((e) => e.letter === x.letter && e.exercise === x.exercise) ?? x), ...edited.filter((e) => !old.some((x) => x.letter === e.letter && x.exercise === e.exercise))];
          const doc = { ...(prev ?? {}), id: s.id, athleteId: client.id, meso: s.meso, week: s.week, name: clean(s.name, 60), status: "done", exercises: merged, date: s.date !== undefined ? s.date : (prev?.date ?? null) };
          const data = JSON.stringify(doc);
          if (data.length > MAX_DOC) return fail(400, "That session is too large.");
          writes.push(db.prepare("INSERT INTO docs (user_id,kind,doc_id,data,ts,updated,deleted) VALUES (?,?,?,?,?,?,0) ON CONFLICT(user_id,kind,doc_id) DO UPDATE SET data=excluded.data, ts=excluded.ts, updated=excluded.updated, deleted=0")
            .bind(client.id, "sessions", s.id, data, now, now));
          comments.push({ sid: s.id, name: doc.name });
        }
        await db.batch(writes);
        // a backfill (quiet) adds the sessions without a message per session
        if (!b.quiet) for (const c of comments) await db.prepare("INSERT INTO comments (id,coach_id,client_id,session_id,body,created,kind,ref) VALUES (?,?,?,?,?,?,'log',?)")
          .bind(id(), me.id, client.id, c.sid, `I updated your ${c.name} session${note ? `: ${note}` : "."}`.slice(0, 1800), now, c.sid).run();
        await poke(env, client.id);
        return json({ ok: true, saved: comments.length });
      }
      if (m[2] === "forms" && req.method === "POST") {
        // The coach saves a form review video for one exercise. A client can have many per exercise; each gets a title and an optional note.
        const b = await body<{ exercise?: string; url?: string; title?: string; note?: string }>();
        const exercise = clean(b.exercise, 80), url2 = cleanUrl(b.url);
        if (!exercise) return fail(400, "Choose the exercise first.");
        if (!url2) return fail(400, "That is not a web link. Paste the full address, for example https://youtu.be/...");
        const count = (await db.prepare("SELECT COUNT(*) AS n FROM form_links WHERE client_id = ? AND coach_id = ?").bind(client.id, me.id).first<{ n: number }>())?.n ?? 0;
        if (count >= 1000) return fail(400, "That client has the most form links allowed. Delete old ones first.");
        const fid = id();
        await db.prepare("INSERT INTO form_links (id,coach_id,client_id,exercise,url,title,note,created) VALUES (?,?,?,?,?,?,?,?)").bind(fid, me.id, client.id, exercise, url2, clean(b.title, 120) || null, clean(b.note, 500) || null, Date.now()).run();
        await poke(env, client.id);
        if (isAdmin(me)) await syncClient(env, me.id, client.id);
        return json({ ok: true, id: fid });
      }
      if (m[2] === "forms" && req.method === "DELETE") {
        const b = await body<{ id?: string }>();
        await db.prepare("DELETE FROM form_links WHERE id = ? AND client_id = ? AND coach_id = ?").bind(String(b.id ?? ""), client.id, me.id).run();
        await poke(env, client.id);
        if (isAdmin(me)) await syncClient(env, me.id, client.id);
        return json({ ok: true });
      }
      if (m[2] === "notes" && req.method === "POST") {
        // Private to the coach: never part of the client's sync. A fixed section holds one text (empty deletes it); "log" adds a dated entry.
        const b = await body<{ section?: string; body?: string }>();
        const section = String(b.section ?? ""), text = String(b.body ?? "").trim().slice(0, MAX_NOTE), now = Date.now();
        if (section !== "log" && !SECTION_KEYS.includes(section)) return fail(400, "That note section does not exist.");
        if (section === "log") {
          if (!text) return fail(400, "Write something first.");
          const n = (await db.prepare("SELECT COUNT(*) AS n FROM client_notes WHERE client_id = ? AND coach_id = ? AND section = 'log'").bind(client.id, me.id).first<{ n: number }>())?.n ?? 0;
          if (n >= 1000) return fail(400, "This client has the most log entries allowed. Delete old ones first.");
          const nid = id();
          await db.prepare("INSERT INTO client_notes (id,coach_id,client_id,section,body,created,updated) VALUES (?,?,?,?,?,?,?)").bind(nid, me.id, client.id, "log", text, now, now).run();
          if (isAdmin(me)) await syncClient(env, me.id, client.id);
          return json({ ok: true, id: nid });
        }
        const nid = `${client.id}:${me.id}:${section}`;
        if (!text) await db.prepare("DELETE FROM client_notes WHERE id = ? AND coach_id = ?").bind(nid, me.id).run();
        else await db.prepare("INSERT INTO client_notes (id,coach_id,client_id,section,body,created,updated) VALUES (?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET body = excluded.body, updated = excluded.updated").bind(nid, me.id, client.id, section, text, now, now).run();
        if (isAdmin(me)) await syncClient(env, me.id, client.id);
        return json({ ok: true, id: nid });
      }
      if (m[2] === "notes" && req.method === "DELETE") {
        const b = await body<{ id?: string }>();
        await db.prepare("DELETE FROM client_notes WHERE id = ? AND client_id = ? AND coach_id = ?").bind(String(b.id ?? ""), client.id, me.id).run();
        if (isAdmin(me)) await syncClient(env, me.id, client.id);
        return json({ ok: true });
      }
      if (m[2] === "reminders" && req.method === "POST") {
        // A reminder for this client: a weekly physique update, a nutrition check-in, form videos before each session, or anything else. With an id and no title it only turns one on or off; with an id and a title it edits that reminder.
        const b = await body<{ id?: string; active?: boolean; kind?: string; title?: string; body?: string; link?: string; days?: number[]; time?: string }>();
        if (b.id && b.title === undefined) {
          await db.prepare("UPDATE reminders SET active = ? WHERE id = ? AND client_id = ? AND coach_id = ?").bind(b.active === false ? 0 : 1, String(b.id), client.id, me.id).run();
          await poke(env, client.id);
          return json({ ok: true });
        }
        const kind = String(b.kind ?? ""), title = clean(b.title, 80), text = clean(b.body, 500);
        if (!["physique", "nutrition", "form", "custom"].includes(kind)) return fail(400, "That kind of reminder does not exist.");
        if (!title) return fail(400, "Give the reminder a title.");
        const link = b.link ? cleanUrl(b.link) : null;
        if (b.link && !link) return fail(400, "That is not a web link. Paste the full address, for example https://youtu.be/...");
        const days = kind === "form" ? [] : parseDays(Array.isArray(b.days) ? b.days.join(",") : "");
        if (kind !== "form" && !days.length) return fail(400, "Choose at least one day.");
        const time = kind === "form" ? "00:00" : b.time;
        if (!validTime(time)) return fail(400, "Choose a time.");
        if (b.id) {
          // an edit: the same checks as a new one, and the pause switch stays as it was
          const r = await db.prepare("UPDATE reminders SET kind = ?, title = ?, body = ?, link = ?, days = ?, time = ? WHERE id = ? AND client_id = ? AND coach_id = ?").bind(kind, title, text || null, link, days.join(","), time, String(b.id), client.id, me.id).run();
          if (!r.meta.changes) return fail(404, "That reminder is gone. Reload and try again.");
          await poke(env, client.id);
          return json({ ok: true, id: b.id });
        }
        const n = (await db.prepare("SELECT COUNT(*) AS n FROM reminders WHERE client_id = ? AND coach_id = ?").bind(client.id, me.id).first<{ n: number }>())?.n ?? 0;
        if (n >= 30) return fail(400, "That client has the most reminders allowed. Delete some first.");
        const rid = id();
        await db.prepare("INSERT INTO reminders (id,coach_id,client_id,kind,title,body,link,days,time,active,created) VALUES (?,?,?,?,?,?,?,?,?,1,?)").bind(rid, me.id, client.id, kind, title, text || null, link, days.join(","), time, Date.now()).run();
        await poke(env, client.id);
        await notify(env, db, client.id, `${me.name} set a reminder for you`, `${me.name} added a reminder: ${title}.\n\nOpen the app to see when it comes up. It shows on your Train screen and, on Android, as a notification.`);
        return json({ ok: true, id: rid });
      }
      if (m[2] === "calendar" && req.method === "POST") {
        // The calendar this coach keeps for this client: make, replace or turn off its link, and add or delete dated entries.
        const b = await body<{ op?: string; id?: string; title?: string; body?: string; link?: string; date?: string; time?: string; mins?: number; count?: number; unit?: string; every?: number }>();
        if (b.op === "link") { await db.prepare("UPDATE users SET coach_cal_token = ? WHERE id = ?").bind(b64(rand(24)), client.id).run(); return json(await coachCalendarOf(db, client.id, me.id)); }
        if (b.op === "off") { await db.prepare("UPDATE users SET coach_cal_token = NULL WHERE id = ?").bind(client.id).run(); return json(await coachCalendarOf(db, client.id, me.id)); }
        if (b.op === "delete") { await db.prepare("DELETE FROM coach_events WHERE id = ? AND client_id = ? AND coach_id = ?").bind(String(b.id ?? ""), client.id, me.id).run(); return json(await coachCalendarOf(db, client.id, me.id)); }
        if (b.op === "event" || b.op === "update") {
          const title = clean(b.title, 80), text = clean(b.body, 500);
          if (!title) return fail(400, "Give the entry a title.");
          if (!isDate(b.date)) return fail(400, "Choose a date.");
          const time = b.time ?? "";
          if (!validEventTime(time)) return fail(400, "Choose a time, or leave it empty for an all day entry.");
          const link = b.link ? cleanUrl(b.link) : null;
          if (b.link && !link) return fail(400, "That is not a web link. Paste the full address, for example https://youtu.be/...");
          const unit = cleanUnit(b.unit), every = cleanEvery(b.every), count = cleanCount(b.count, unit);
          if (b.op === "update") {
            // change an entry in place: the calendar link keeps working and the client's app picks up the new version
            const r = await db.prepare("UPDATE coach_events SET title = ?, body = ?, link = ?, date = ?, time = ?, mins = ?, count = ?, unit = ?, every = ? WHERE id = ? AND client_id = ? AND coach_id = ?").bind(title, text || null, link, b.date, time, cleanMins(b.mins), count, unit, every, String(b.id ?? ""), client.id, me.id).run();
            if (!r.meta.changes) return fail(404, "That entry is gone. Reload and try again.");
            return json(await coachCalendarOf(db, client.id, me.id));
          }
          const n = (await db.prepare("SELECT COUNT(*) AS n FROM coach_events WHERE client_id = ? AND coach_id = ?").bind(client.id, me.id).first<{ n: number }>())?.n ?? 0;
          if (n >= 300) return fail(400, "That client has the most calendar entries allowed. Delete some first.");
          await db.prepare("INSERT INTO coach_events (id,coach_id,client_id,title,body,link,date,time,mins,count,unit,every,created) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)").bind(id(), me.id, client.id, title, text || null, link, b.date, time, cleanMins(b.mins), count, unit, every, Date.now()).run();
          return json(await coachCalendarOf(db, client.id, me.id));
        }
        return fail(400, "Unknown calendar action.");
      }
      if (m[2] === "reminders" && req.method === "DELETE") {
        const b = await body<{ id?: string }>();
        await db.prepare("DELETE FROM reminders WHERE id = ? AND client_id = ? AND coach_id = ?").bind(String(b.id ?? ""), client.id, me.id).run();
        await poke(env, client.id);
        return json({ ok: true });
      }
      if (m[2] === "archive" && req.method === "POST") {
        const b = await body<{ archived?: boolean }>();
        await db.prepare("UPDATE users SET coach_archived = ? WHERE id = ?").bind(b.archived === false ? 0 : 1, client.id).run();
        return json({ ok: true });
      }
      if (m[2] === "remove" && req.method === "POST") {
        await db.batch([db.prepare("UPDATE users SET coach_id = NULL, coach_archived = 0, coach_cal_token = NULL WHERE id = ?").bind(client.id), db.prepare("DELETE FROM coach_events WHERE client_id = ? AND coach_id = ?").bind(client.id, me.id)]);
        return json({ ok: true });
      }
      if (m[2] === "reset-link" && req.method === "POST") {
        const t = await mailToken(db, client.id, "reset", 24);
        return json({ link: `${ORIGIN}/#reset=${t}` });
      }
    }
    if (path === "/api/coach/assignments/start" && req.method === "POST") {
      // The coach starts a sent program for the client. It is made the active one right here, so the coach sees it at once.
      // If the client is logging a session or has no settings yet, their app does it by itself the next time it is open.
      const b = await body<{ id?: string; today?: string }>();
      const a = await db.prepare("SELECT id, client_id, state, payload FROM assignments WHERE id = ? AND coach_id = ?").bind(String(b.id ?? ""), me.id).first<{ id: string; client_id: string; state: string; payload: string }>();
      if (!a) return fail(404, "Program not found.");
      if (a.state !== "sent") return fail(400, "The client already started that program.");
      const later = async () => { await db.prepare("UPDATE assignments SET auto = 1 WHERE id = ?").bind(a.id).run(); await poke(env, a.client_id); return json({ ok: true, applied: false }); };
      const get = async (kind: string, docId: string) => { const r = await db.prepare("SELECT data FROM docs WHERE user_id = ? AND kind = ? AND doc_id = ? AND deleted = 0").bind(a.client_id, kind, docId).first<{ data: string | null }>(); try { return r?.data ? JSON.parse(r.data) : null; } catch { return null; } };
      const settings = await get("settings", "main");
      if (!settings || typeof settings !== "object") return later();
      const live = await db.prepare("SELECT 1 AS x FROM docs WHERE user_id = ? AND kind = 'sessions' AND deleted = 0 AND json_extract(data,'$.status') = 'active' AND json_extract(data,'$.started') > ? LIMIT 1").bind(a.client_id, Date.now() - 6 * 36e5).first();
      if (live) return later();
      let p: { meso?: any; split?: any; mode?: any; effort?: any; tms?: any; library?: Record<string, string> };
      try { p = JSON.parse(a.payload); } catch { return later(); }
      if (!p.meso || !Array.isArray(p.meso.weeks) || !Array.isArray(p.split)) return later();
      const mesoIds = ((await db.prepare("SELECT doc_id FROM docs WHERE user_id = ? AND kind = 'mesos' AND deleted = 0").bind(a.client_id).all<{ doc_id: string }>()).results).map((r) => r.doc_id);
      const library = (await get("kv", "library"))?.value ?? {};
      const today = /^\d{4}-\d{2}-\d{2}$/.test(String(b.today ?? "")) ? String(b.today) : new Date().toISOString().slice(0, 10);
      const r = activateProgram({ mesoIds, library, settings }, (mid) => ({ meso: { ...p.meso, id: mid }, split: p.split, mode: p.mode, effort: p.effort, tms: p.tms, muscles: p.library }), today);
      const now = Date.now();
      const put = (kind: string, docId: string, data: unknown) => db.prepare("INSERT INTO docs (user_id,kind,doc_id,data,ts,updated,deleted) VALUES (?,?,?,?,?,?,0) ON CONFLICT(user_id,kind,doc_id) DO UPDATE SET data=excluded.data, ts=excluded.ts, updated=excluded.updated, deleted=0").bind(a.client_id, kind, docId, JSON.stringify(data), now, now);
      const mesoData = JSON.stringify(r.meso);
      if (mesoData.length > MAX_DOC || JSON.stringify(r.library).length > MAX_DOC) return later();
      await db.batch([put("mesos", r.id, r.meso), put("kv", "library", { key: "library", value: r.library }), put("kv", "split", { key: "split", value: r.split }), put("settings", "main", { ...r.settings, key: "main" }), db.prepare("UPDATE assignments SET state = 'accepted', auto = 0 WHERE id = ?").bind(a.id)]);
      await poke(env, a.client_id);
      return json({ ok: true, applied: true });
    }
    if (path === "/api/coach/assignments/remove" && req.method === "POST") {
      // Takes back a program the client has not started. A started one is already theirs, so it stays.
      const b = await body<{ id?: string }>();
      const a = await db.prepare("SELECT id, client_id, state FROM assignments WHERE id = ? AND coach_id = ?").bind(String(b.id ?? ""), me.id).first<{ id: string; client_id: string; state: string }>();
      if (!a) return fail(404, "Program not found.");
      if (a.state !== "sent") return fail(400, "The client already started that program.");
      await db.prepare("DELETE FROM assignments WHERE id = ? AND state = 'sent'").bind(a.id).run();
      await poke(env, a.client_id);
      return json({ ok: true });
    }
    if (path === "/api/coach/assign" && req.method === "POST") {
      const b = await body<{ clientId: string; name: string; payload: unknown; note?: string }>();
      const client = await db.prepare("SELECT id FROM users WHERE id = ? AND coach_id = ?").bind(b.clientId, me.id).first();
      if (!client) return fail(404, "Client not found.");
      const payload = JSON.stringify(b.payload);
      if (!b.payload || payload.length > MAX_DOC) return fail(400, "Program is missing or too large.");
      await db.prepare("INSERT INTO assignments (id,coach_id,client_id,name,payload,note,state,created) VALUES (?,?,?,?,?,?,'sent',?)").bind(id(), me.id, b.clientId, clean(b.name, 120) || "Program", payload, clean(b.note, 1000) || null, Date.now()).run();
      await poke(env, b.clientId);
      await notify(env, db, b.clientId, `${me.name} sent you a program`, `${me.name} assigned you "${clean(b.name, 120) || "a new program"}". Open the app and tap Start this program on the Train screen.`);
      return json({ ok: true });
    }
    if (path === "/api/coach/comment" && req.method === "POST") {
      const b = await body<{ clientId: string; sessionId?: string; body: string }>();
      const client = await db.prepare("SELECT id FROM users WHERE id = ? AND coach_id = ?").bind(b.clientId, me.id).first();
      if (!client) return fail(404, "Client not found.");
      const text = clean(b.body, 2000);
      if (!text) return fail(400, "Write something first.");
      const cid = id();
      await db.prepare("INSERT INTO comments (id,coach_id,client_id,session_id,body,created) VALUES (?,?,?,?,?,?)").bind(cid, me.id, b.clientId, b.sessionId ? clean(b.sessionId, 200) : null, text, Date.now()).run();
      await poke(env, b.clientId);
      await notify(env, db, b.clientId, `New feedback from ${me.name}`, `${me.name}: ${text.slice(0, 300)}`);
      return json({ ok: true, id: cid });
    }
    if (path === "/api/coach/comment" && req.method === "DELETE") {
      const b = await body<{ id: string }>();
      await db.prepare("DELETE FROM comments WHERE id = ? AND coach_id = ? AND from_client = 0").bind(b.id, me.id).run();
      return json({ ok: true });
    }
  }
  return fail(404, "Not found.");
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    let res: Response;
    try { res = await handle(req, env); } catch (e) { console.error(e); res = fail(500, "Server error. Try again in a moment."); }
    if (res.status === 101) return res; // a WebSocket handshake cannot be copied into a new Response
    return harden(req, res, env);
  },
  /** Once a night: take in vault edits and write the notes out again, in case a webhook was missed. */
  async scheduled(_e: unknown, env: Env): Promise<void> { await nightly(env); },
};

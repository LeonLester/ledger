/** Keeps the coach's client notes in step with a private GitHub repo, which Obsidian opens as a vault. Ledger and the vault both edit the notes; a note section changed on one side only is copied across. */
import { clientMarkdown, indexNote, norm, parseNote, safeName, type ParsedNote, type VaultClient } from "../src/lib/vault";
import { MAX_NOTE, NOTE_SECTIONS } from "../src/lib/notes";

export const vaultOn = (env: Env) => !!(env.GITHUB_TOKEN && env.GITHUB_REPO);
const branch = (env: Env) => env.GITHUB_BRANCH || "main";
const rid = () => crypto.randomUUID().replace(/-/g, "").slice(0, 16);
const SYNC_MSG = "Ledger sync";

async function gh(env: Env, path: string, init: RequestInit = {}, raw = false): Promise<Response> {
  const r = await fetch(`https://api.github.com/repos/${env.GITHUB_REPO}${path}`, {
    ...init,
    headers: { authorization: `Bearer ${env.GITHUB_TOKEN}`, accept: raw ? "application/vnd.github.raw+json" : "application/vnd.github+json", "x-github-api-version": "2022-11-28", "user-agent": "ledger-vault", ...(init.body ? { "content-type": "application/json" } : {}) },
  });
  if (!r.ok) throw new Error(`GitHub ${r.status} on ${init.method ?? "GET"} ${path.split("?")[0]}: ${(await r.text()).slice(0, 160)}`);
  return r;
}
const gj = async <T,>(env: Env, path: string, init?: RequestInit) => (await gh(env, path, init)).json() as Promise<T>;
const send = (method: string, body: unknown): RequestInit => ({ method, body: JSON.stringify(body) });

interface Row { client_id: string; path: string; sha: string | null }
interface NoteRow { id: string; section: string; body: string; created: number; updated: number; synced: string | null }
interface Who { id: string; name: string; email: string }

const clientsOf = async (db: D1Database, coachId: string, only?: string[] | null) =>
  (await db.prepare("SELECT id, name, email FROM users WHERE coach_id = ? ORDER BY name").bind(coachId).all<Who>()).results.filter((c) => !only || only.includes(c.id));

async function loadClient(db: D1Database, coachId: string, c: Who): Promise<VaultClient> {
  const docs = (await db.prepare("SELECT kind, doc_id, data FROM docs WHERE user_id = ? AND deleted = 0 AND (kind IN ('sessions','mesos','settings') OR (kind = 'kv' AND doc_id = 'intake'))").bind(c.id).all<{ kind: string; doc_id: string; data: string }>()).results;
  const data: Record<string, any[]> = {};
  for (const d of docs) {
    const j = JSON.parse(d.data) as Record<string, any>;
    // only what the note prints: a session's exercises and a block's weeks stay out of memory
    const slim = d.kind === "sessions" ? { status: j.status, finished: j.finished, date: j.date, name: j.name, week: j.week } : d.kind === "mesos" ? { id: j.id, name: j.name } : j;
    (data[d.kind] ??= []).push({ __id: d.doc_id, ...slim });
  }
  const forms = (await db.prepare("SELECT id, exercise, url, title, note, created FROM form_links WHERE client_id = ? AND coach_id = ?").bind(c.id, coachId).all()).results as unknown as VaultClient["forms"];
  const notes = (await db.prepare("SELECT id, section, body, created, updated FROM client_notes WHERE client_id = ? AND coach_id = ?").bind(c.id, coachId).all()).results as unknown as VaultClient["notes"];
  return { name: c.name, email: c.email, data, forms, notes };
}

/** One note file per client, kept for good once chosen. A second client with the same name gets four characters of their id added. */
async function ensureRows(db: D1Database, coachId: string, clients: Who[]): Promise<{ rows: Map<string, Row>; fresh: boolean }> {
  const all = (await db.prepare("SELECT client_id, path, sha FROM vault_files WHERE coach_id = ?").bind(coachId).all<Row>()).results;
  const rows = new Map(all.map((r) => [r.client_id, r]));
  const used = new Set(all.map((r) => r.path.toLowerCase()));
  let fresh = false;
  for (const c of clients) {
    if (rows.has(c.id)) continue;
    const base = `Clients/${safeName(c.name)}`;
    const path = used.has(`${base}.md`.toLowerCase()) ? `${base} (${c.id.slice(0, 4)}).md` : `${base}.md`;
    used.add(path.toLowerCase());
    await db.prepare("INSERT INTO vault_files (coach_id, client_id, path, sha) VALUES (?,?,?,NULL)").bind(coachId, c.id, path).run();
    rows.set(c.id, { client_id: c.id, path, sha: null }); fresh = true;
  }
  return { rows, fresh };
}

const mergeMark = "\n\n[Also edited in the vault, check:]\n";

/** Copies what changed in the vault copy of one note into Ledger. Each section is compared with the text last written to the vault. */
export async function applyNote(db: D1Database, coachId: string, clientId: string, p: ParsedNote): Promise<{ changed: boolean; conflicts: number }> {
  const rows = (await db.prepare("SELECT id, section, body, created, updated, synced FROM client_notes WHERE client_id = ? AND coach_id = ?").bind(clientId, coachId).all<NoteRow>()).results;
  const now = Date.now();
  const writes: ReturnType<D1Database["prepare"]>[] = [];
  let changed = false, conflicts = 0;
  /** what to store for text v of a row whose Ledger text is l and vault base is b, or null when nothing should change */
  const decide = (v: string, l: string, b: string): { body: string; conflict: boolean } | null => {
    if (v === l) return null;
    if (v === b) return null;
    if (l === b) return { body: v, conflict: false };
    return { body: `${l}${mergeMark}${v}`.slice(0, MAX_NOTE), conflict: true };
  };
  for (const s of NOTE_SECTIONS) {
    if (!(s.key in p.sections)) continue;
    const v = norm(p.sections[s.key]).slice(0, MAX_NOTE);
    const row = rows.find((r) => r.section === s.key);
    const l = row ? norm(row.body) : "", b = row ? norm(row.synced ?? "") : "";
    if (row && v === l && row.synced !== row.body) { writes.push(db.prepare("UPDATE client_notes SET synced = ? WHERE id = ?").bind(row.body, row.id)); continue; }
    const d = decide(v, l, b);
    if (!d) continue;
    changed = true; if (d.conflict) conflicts++;
    const nid = row?.id ?? `${clientId}:${coachId}:${s.key}`;
    if (!d.body) { if (row) writes.push(db.prepare("DELETE FROM client_notes WHERE id = ?").bind(nid)); continue; }
    writes.push(db.prepare("INSERT INTO client_notes (id,coach_id,client_id,section,body,created,updated,synced) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET body = excluded.body, updated = excluded.updated, synced = excluded.synced").bind(nid, coachId, clientId, s.key, d.body, now, now, v));
  }
  const log = rows.filter((r) => r.section === "log");
  let count = log.length;
  for (const e of p.log) {
    const body = norm(e.body).slice(0, MAX_NOTE);
    if (!e.id) {
      if (count >= 1000) continue;
      count++; changed = true;
      const created = e.date && Number.isFinite(Date.parse(`${e.date}T12:00:00Z`)) ? Date.parse(`${e.date}T12:00:00Z`) : now;
      writes.push(db.prepare("INSERT INTO client_notes (id,coach_id,client_id,section,body,created,updated,synced) VALUES (?,?,?,?,?,?,?,?)").bind(rid(), coachId, clientId, "log", body, created, now, body));
      continue;
    }
    const row = log.find((r) => r.id === e.id);
    if (!row) continue; // deleted in Ledger since: do not bring it back
    const l = norm(row.body), b = norm(row.synced ?? "");
    if (body === l && row.synced !== row.body) { writes.push(db.prepare("UPDATE client_notes SET synced = ? WHERE id = ?").bind(row.body, row.id)); continue; }
    const d = decide(body, l, b);
    if (!d) continue;
    changed = true; if (d.conflict) conflicts++;
    writes.push(db.prepare("UPDATE client_notes SET body = ?, updated = ?, synced = ? WHERE id = ?").bind(d.body, now, body, row.id));
  }
  if (p.hasLog) {
    // an entry that was in the vault and is gone from it was deleted there; if Ledger changed it since, it stays
    for (const row of log) if (row.synced !== null && !p.log.some((e) => e.id === row.id) && norm(row.body) === norm(row.synced)) { changed = true; writes.push(db.prepare("DELETE FROM client_notes WHERE id = ?").bind(row.id)); }
  }
  for (let i = 0; i < writes.length; i += 80) await db.batch(writes.slice(i, i + 80));
  return { changed, conflicts };
}

export interface PullResult { touched: string[]; applied: number; conflicts: number }
/** Reads the note files that changed in the repo since the last sync and copies their edits into Ledger. */
export async function pull(env: Env, coachId: string, only?: string[] | null): Promise<PullResult> {
  const db = env.DB;
  const rows = (await db.prepare("SELECT client_id, path, sha FROM vault_files WHERE coach_id = ?").bind(coachId).all<Row>()).results.filter((r) => r.sha !== null && (!only || only.includes(r.client_id)));
  const out: PullResult = { touched: [], applied: 0, conflicts: 0 };
  if (!rows.length) return out;
  const tree = await gj<{ tree: { path: string; type: string; sha: string }[] }>(env, `/git/trees/${encodeURIComponent(branch(env))}?recursive=1`);
  const shaOf = new Map(tree.tree.filter((t) => t.type === "blob").map((t) => [t.path, t.sha]));
  for (const r of rows) {
    const sha = shaOf.get(r.path);
    if (!sha || sha === r.sha) continue;
    const text = await (await gh(env, `/git/blobs/${sha}`, {}, true)).text();
    const res = await applyNote(db, coachId, r.client_id, parseNote(text));
    await db.prepare("UPDATE vault_files SET sha = ? WHERE coach_id = ? AND client_id = ?").bind(sha, coachId, r.client_id).run();
    if (res.changed) { out.touched.push(r.client_id); out.applied++; }
    out.conflicts += res.conflicts;
  }
  return out;
}

export interface PushResult { files: number; committed: boolean }
/** Writes the notes of the given clients (all when null) to the repo in one commit. */
export async function push(env: Env, coachId: string, ids: string[] | null, message = SYNC_MSG): Promise<PushResult> {
  const db = env.DB;
  const everyone = await clientsOf(db, coachId, null);
  const { rows, fresh } = await ensureRows(db, coachId, everyone);
  const who = ids ? everyone.filter((c) => ids.includes(c.id)) : everyone;
  if (!who.length) return { files: 0, committed: false };
  const files: { path: string; content: string }[] = [];
  for (const c of who) files.push({ path: rows.get(c.id)!.path, content: clientMarkdown(await loadClient(db, coachId, c)) });
  if (!ids || fresh) files.push({ path: "Clients.md", content: indexNote(everyone.map((c) => rows.get(c.id)!.path.replace(/^Clients\//, "").replace(/\.md$/, ""))) });
  const br = branch(env);
  let shas = new Map<string, string>(), committed = false;
  for (let attempt = 0; ; attempt++) {
    const head = (await gj<{ object: { sha: string } }>(env, `/git/ref/heads/${encodeURIComponent(br)}`)).object.sha;
    const base = (await gj<{ tree: { sha: string } }>(env, `/git/commits/${head}`)).tree.sha;
    const t = await gj<{ sha: string }>(env, "/git/trees", send("POST", { base_tree: base, tree: files.map((f) => ({ path: f.path, mode: "100644", type: "blob", content: f.content })) }));
    if (t.sha !== base) {
      const c = await gj<{ sha: string }>(env, "/git/commits", send("POST", { message: `${message}: ${who.length} note${who.length === 1 ? "" : "s"}`, tree: t.sha, parents: [head] }));
      try { await gh(env, `/git/refs/heads/${encodeURIComponent(br)}`, send("PATCH", { sha: c.sha })); committed = true; }
      catch (e) { if (attempt < 2) continue; throw e; } // somebody pushed in between: build on the new head
    }
    const full = await gj<{ tree: { path: string; type: string; sha: string }[] }>(env, `/git/trees/${t.sha}?recursive=1`);
    shas = new Map(full.tree.filter((x) => x.type === "blob").map((x) => [x.path, x.sha]));
    break;
  }
  const writes: ReturnType<D1Database["prepare"]>[] = [];
  for (const c of who) {
    const sha = shas.get(rows.get(c.id)!.path);
    if (sha) writes.push(db.prepare("UPDATE vault_files SET sha = ? WHERE coach_id = ? AND client_id = ?").bind(sha, coachId, c.id));
    writes.push(db.prepare("UPDATE client_notes SET synced = body WHERE coach_id = ? AND client_id = ?").bind(coachId, c.id));
  }
  for (let i = 0; i < writes.length; i += 80) await db.batch(writes.slice(i, i + 80));
  return { files: files.length, committed };
}

/** Pull what the vault changed, then write the current notes back. */
export async function syncAll(env: Env, coachId: string, message = SYNC_MSG) {
  const pulled = await pull(env, coachId);
  const pushed = await push(env, coachId, null, message);
  return { ...pulled, ...pushed };
}
/** After a note changes in Ledger: take in anything the vault changed first, so a push never covers an edit that is already on GitHub. Never throws. */
export async function syncClient(env: Env, coachId: string, clientId: string) {
  if (!vaultOn(env)) return;
  try { await pull(env, coachId, [clientId]); await push(env, coachId, [clientId]); } catch (e) { console.error("vault sync failed", String(e)); }
}

async function hmac(secret: string, text: string) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return [...new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(text)))].map((b) => b.toString(16).padStart(2, "0")).join("");
}
/** GitHub tells us the vault changed: take the edits in and write the tidied notes back. */
export async function webhook(req: Request, env: Env): Promise<Response> {
  const ok = (m: string) => new Response(JSON.stringify({ ok: true, note: m }), { headers: { "content-type": "application/json" } });
  if (!vaultOn(env) || !env.GITHUB_WEBHOOK_SECRET) return new Response("Not found", { status: 404 });
  const raw = await req.text();
  const sig = (req.headers.get("x-hub-signature-256") ?? "").replace(/^sha256=/, "");
  const want = await hmac(env.GITHUB_WEBHOOK_SECRET, raw);
  let diff = sig.length ^ want.length;
  for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ (sig.charCodeAt(i) || 0);
  if (diff !== 0) return new Response("Bad signature", { status: 401 });
  const ev = req.headers.get("x-github-event");
  if (ev === "ping") return ok("pong");
  if (ev !== "push") return ok("ignored");
  const p = JSON.parse(raw) as { ref?: string; head_commit?: { message?: string } };
  if (p.ref !== `refs/heads/${branch(env)}`) return ok("other branch");
  if ((p.head_commit?.message ?? "").startsWith(SYNC_MSG)) return ok("our own commit");
  const coaches = (await env.DB.prepare("SELECT DISTINCT coach_id FROM vault_files").all<{ coach_id: string }>()).results;
  for (const c of coaches) {
    try { const r = await pull(env, c.coach_id); if (r.touched.length) await push(env, c.coach_id, r.touched); } catch (e) { console.error("vault webhook failed", String(e)); }
  }
  return ok("synced");
}

export async function nightly(env: Env) {
  if (!vaultOn(env)) return;
  const coaches = (await env.DB.prepare("SELECT DISTINCT coach_id FROM vault_files").all<{ coach_id: string }>()).results;
  for (const c of coaches) { try { await syncAll(env, c.coach_id, `${SYNC_MSG} (nightly)`); } catch (e) { console.error("vault nightly failed", String(e)); } }
}

// Read-only share: runs the real Worker against the real migrations on SQLite.
import { DatabaseSync } from "node:sqlite";
import { readdirSync, readFileSync } from "node:fs";
import worker from "../worker/index.ts";

let bad = 0;
const ok = (c, m) => { console.log(`${c ? "ok  " : "FAIL"} ${m}`); if (!c) bad++; };
const sql = new DatabaseSync(":memory:");
for (const f of readdirSync("migrations").filter((x) => x.endsWith(".sql")).sort()) sql.exec(readFileSync(`migrations/${f}`, "utf8"));
const stmt = (q, args = []) => ({ bind: (...a) => stmt(q, a), _run: () => sql.prepare(q).run(...args),
  run: async () => { const r = sql.prepare(q).run(...args); return { meta: { changes: Number(r.changes) } }; },
  first: async () => sql.prepare(q).get(...args) ?? null, all: async () => ({ results: sql.prepare(q).all(...args) }) });
const sent = [];
const env = { DB: { prepare: (q) => stmt(q), batch: async (xs) => { for (const x of xs) x._run(); return []; } }, EMAIL: { send: async (m) => { sent.push(m); } }, PUBLIC_ORIGIN: "https://t.test" };

const user = async (id, email, name, role = "athlete", coach = null) => {
  sql.prepare("INSERT INTO users (id,email,email_key,name,salt,hash,role,coach_id,created) VALUES (?,?,?,?,?,?,?,?,?)").run(id, email, email.toLowerCase(), name, "", "", role, coach, 1);
  const tok = `tok-${id}`;
  sql.prepare("INSERT INTO tokens (hash, user_id, expires, label, created) VALUES (?,?,?,?,?)").run(await tokenHash(tok), id, Date.now() + 1e9, "t", 1);
  return tok;
};
// same encoding as the Worker: SHA-256, URL-safe base64
const tokenHash = async (t) => btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t))))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const call = async (tok, method, path, body) => {
  const res = await worker.fetch(new Request(`https://t.test${path}`, { method, headers: { authorization: `Bearer ${tok}`, "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) }), env);
  return { status: res.status, json: await res.json().catch(() => ({})) };
};
const doc = (u, kind, id, data) => sql.prepare("INSERT INTO docs (user_id,kind,doc_id,data,ts,updated,deleted) VALUES (?,?,?,?,?,?,0)").run(u, kind, id, JSON.stringify(data), Date.now(), Date.now());

const owner = await user("o1", "Radka@example.com", "Radka", "coach");
const viewer = await user("v1", "admin@example.com", "Admin");
const other = await user("x1", "other@example.com", "Other");
doc("o1", "sessions", "s1", { id: "s1", status: "done", name: "Upper" });
doc("o1", "mesos", "m1", { id: "m1", name: "Block", weeks: [] });
doc("o1", "pains", "p1", { area: "knee", level: 3 });
doc("o1", "settings", "main", { key: "main", activeMeso: "m1", mealcostCode: "SECRET" });
doc("o1", "kv", "library", { key: "library", value: { Squat: { muscle: "Quads" } } });
doc("o1", "kv", "intake", { key: "intake", value: { injuries: "private" } });
doc("o1", "adjustments", "a1", { x: 1 });

let r = await call(viewer, "GET", "/api/shared/o1");
ok(r.status === 404, "no share row: 404");
r = await call(owner, "POST", "/api/share", { email: "admin@example.com" });
const same = JSON.stringify(r.json);
ok(r.status === 200 && sql.prepare("SELECT COUNT(*) n FROM shares").get().n === 1, "owner shares with a registered address");
ok(sent.length === 1 && sent[0].to === "admin@example.com", "viewer gets a notice");
r = await call(owner, "POST", "/api/share", { email: "nobody@example.com" });
ok(r.status === 200 && JSON.stringify(r.json) === same, "unknown address gets the identical answer");
r = await call(owner, "POST", "/api/share", { email: "RADKA@example.com" });
ok(r.status === 400, "cannot share with yourself");
r = await call(owner, "POST", "/api/share", { email: "admin@example.com" });
ok(r.status === 200 && sql.prepare("SELECT COUNT(*) n FROM shares").get().n === 1 && sent.length === 1, "sharing twice keeps one row and sends one notice");

r = await call(viewer, "GET", "/api/shared/o1");
ok(r.status === 200 && r.json.owner.name === "Radka", "viewer reads the shared account");
const kinds = Object.keys(r.json.data).sort().join(",");
ok(kinds === "kv,mesos,pains,sessions", `data kinds: ${kinds}`);
ok(r.json.data.kv.every((k) => k.__id === "library" || k.__id === "split"), "kv limited to library and split");
const text = JSON.stringify(r.json);
ok(!/SECRET|private|example\.com|mealcost/i.test(text), "no settings, intake or email in the response");
ok(r.json.activeMeso === "m1", "only the active block id from settings");
r = await call(other, "GET", "/api/shared/o1");
ok(r.status === 404, "a third person gets 404");
r = await call(owner, "GET", "/api/shared/v1");
ok(r.status === 404, "sharing is one way: the owner cannot read the viewer");
r = await call(viewer, "GET", "/api/shares");
ok(r.json.received.length === 1 && r.json.received[0].ownerId === "o1" && !("email" in r.json.received[0]), "received list has no owner email");
r = await call(owner, "GET", "/api/shares");
ok(r.json.given.length === 1 && r.json.given[0].lastViewed > 0 && r.json.given[0].email === "admin@example.com", "owner sees the viewer and last viewed");
const lv = sql.prepare("SELECT last_viewed FROM shares").get().last_viewed;
await call(viewer, "GET", "/api/shared/o1");
ok(sql.prepare("SELECT last_viewed FROM shares").get().last_viewed === lv, "last_viewed moves at most once an hour");

// no write path: the coach and sync routes refuse a shared owner's id
r = await call(viewer, "POST", "/api/coach/comment", { clientId: "o1", body: "x" });
ok(r.status === 403, "athlete cannot use coach routes");
const coachViewer = await user("c1", "coach@example.com", "Coach", "coach");
await call(owner, "POST", "/api/share", { email: "coach@example.com" });
for (const [m, p, b] of [["POST", "/api/coach/comment", { clientId: "o1", body: "x" }], ["POST", "/api/coach/assign", { clientId: "o1", name: "p", payload: {} }], ["POST", "/api/coach/clients/o1/log", { sessions: [] }], ["POST", "/api/coach/clients/o1/program", {}], ["POST", "/api/coach/clients/o1/notes", {}], ["POST", "/api/coach/clients/o1/reminders", {}], ["POST", "/api/import", { clientId: "o1" }], ["GET", "/api/coach/clients/o1/data"], ["POST", "/api/shared/o1", {}], ["DELETE", "/api/shared/o1"], ["PUT", "/api/shared/o1", {}]]) {
  r = await call(coachViewer, m, p, b);
  ok(r.status >= 400 && r.status < 500, `${m} ${p} refused for a coach who is only a viewer (${r.status})`);
}
ok(sql.prepare("SELECT COUNT(*) n FROM comments").get().n === 0 && sql.prepare("SELECT COUNT(*) n FROM assignments").get().n === 0, "nothing was written");
r = await call(coachViewer, "GET", "/api/live?c=o1");
ok(r.status >= 400, "live room of a shared owner is refused");

// limit of five
for (let i = 0; i < 4; i++) { await user(`e${i}`, `e${i}@example.com`, `E${i}`); await call(owner, "POST", "/api/share", { email: `e${i}@example.com` }); }
ok(sql.prepare("SELECT COUNT(*) n FROM shares").get().n === 5, "five shares held");
r = await call(owner, "POST", "/api/share", { email: "x@nowhere.test" });
ok(r.status === 400, "sixth share refused, whoever the address is");

// revoke
r = await call(owner, "DELETE", "/api/share", { viewerId: "v1" });
r = await call(viewer, "GET", "/api/shared/o1");
ok(r.status === 404, "revoked: 404 at once");
r = await call(viewer, "DELETE", "/api/share", { viewerId: "v1" });
ok(sql.prepare("SELECT COUNT(*) n FROM shares WHERE owner_id = 'o1'").get().n === 4, "a viewer cannot remove a share by calling revoke");

// account delete clears shares
r = await call(owner, "DELETE", "/api/account");
ok(sql.prepare("SELECT COUNT(*) n FROM shares").get().n === 0, "deleting the owner removes the shares");
if (bad) { console.error(`${bad} failed`); process.exit(1); }
console.log("share tests passed");

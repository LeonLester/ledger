import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { applyNote } from "../worker/vault.ts";
import { parseNote, clientMarkdown } from "../src/lib/vault.ts";

let bad = 0;
const ok = (c, m) => { console.log(`${c ? "ok  " : "FAIL"} ${m}`); if (!c) bad++; };
const sql = new DatabaseSync(":memory:");
sql.exec("CREATE TABLE client_notes (id TEXT PRIMARY KEY, coach_id TEXT NOT NULL, client_id TEXT NOT NULL, section TEXT NOT NULL, body TEXT NOT NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL, synced TEXT)");
/** the slice of D1 the sync code uses, on SQLite */
const stmt = (q, args = []) => ({ bind: (...a) => stmt(q, a), run: async () => sql.prepare(q).run(...args), first: async () => sql.prepare(q).get(...args) ?? null, all: async () => ({ results: sql.prepare(q).all(...args) }), _run: () => sql.prepare(q).run(...args) });
const db = { prepare: (q) => stmt(q), batch: async (xs) => { for (const x of xs) x._run(); return []; } };
const put = (id, section, body, synced, created = 1) => sql.prepare("INSERT OR REPLACE INTO client_notes VALUES (?,?,?,?,?,?,?,?)").run(id, "c", "k", section, body, created, created, synced);
const get = (id) => sql.prepare("SELECT body, synced FROM client_notes WHERE id = ?").get(id);
const reset = () => sql.exec("DELETE FROM client_notes");
const note = (sections = {}, log = "") => `---\ntype: client\n---\n# A\n\n## Profile\n\nx\n\n${["injuries", "sleep"].map((k) => `## ${k === "injuries" ? "Injury history" : "Sleep"}\n\n${sections[k] ?? "_Nothing yet._"}\n`).join("\n")}\n## Log\n\n${log || "_No entries yet._"}\n\n## Form reviews\n\n_No links yet._\n`;

// vault edited, Ledger untouched since the last sync: the edit comes in
reset(); put("k:c:injuries", "injuries", "ACL 2019", "ACL 2019");
let r = await applyNote(db, "c", "k", parseNote(note({ injuries: "ACL 2019\nand a meniscus tear" })));
ok(r.changed && r.conflicts === 0 && get("k:c:injuries").body === "ACL 2019\nand a meniscus tear" && get("k:c:injuries").synced === "ACL 2019\nand a meniscus tear", "vault edit is copied into Ledger");

// Ledger edited, vault still shows the old text: nothing is overwritten
reset(); put("k:c:injuries", "injuries", "ACL 2019, now rehabbed", "ACL 2019");
r = await applyNote(db, "c", "k", parseNote(note({ injuries: "ACL 2019" })));
ok(!r.changed && get("k:c:injuries").body === "ACL 2019, now rehabbed", "Ledger edit is not overwritten by a stale vault");

// both edited: Ledger text stays and the vault text is kept under it
reset(); put("k:c:injuries", "injuries", "ACL 2019, rehabbed", "ACL 2019");
r = await applyNote(db, "c", "k", parseNote(note({ injuries: "ACL 2019, left knee" })));
ok(r.changed && r.conflicts === 1 && get("k:c:injuries").body.startsWith("ACL 2019, rehabbed") && get("k:c:injuries").body.includes("ACL 2019, left knee"), "both edited: nothing is lost");

// a section written only in the vault is created; one cleared in the vault is deleted
reset(); put("k:c:injuries", "injuries", "old", "old");
r = await applyNote(db, "c", "k", parseNote(note({ sleep: "6 hours" })));
ok(get("k:c:sleep")?.body === "6 hours", "new section created from the vault");
ok(get("k:c:injuries") === undefined, "section cleared in the vault is removed");

// nothing changed: only the base moves forward
reset(); put("k:c:injuries", "injuries", "same", null);
r = await applyNote(db, "c", "k", parseNote(note({ injuries: "same" })));
ok(!r.changed && get("k:c:injuries").synced === "same", "equal text advances the base");

// log entries
reset(); put("e1", "log", "kept", "kept", 10); put("e2", "log", "removed in vault", "removed in vault", 20); put("e3", "log", "Ledger changed it", "old text", 30); put("e4", "log", "new in Ledger", null, 40); put("e5", "log", "edit me", "edit me", 50);
const log = "### 2026-01-01 <!--id:e1-->\n\nkept\n\n### 2026-01-02 <!--id:e5-->\n\nedited in vault\n\n### 2026-02-03\n\nwritten in Obsidian\n";
r = await applyNote(db, "c", "k", parseNote(note({}, log)));
ok(get("e1").body === "kept", "unchanged entry stays");
ok(get("e2") === undefined, "entry deleted in the vault is deleted");
ok(get("e3")?.body === "Ledger changed it", "deleted in vault but edited in Ledger: kept");
ok(get("e4")?.body === "new in Ledger", "entry not yet exported is kept");
ok(get("e5").body === "edited in vault", "entry edit is copied");
const added = sql.prepare("SELECT body, created, synced FROM client_notes WHERE section = 'log' AND body = 'written in Obsidian'").get();
ok(added && added.created === Date.parse("2026-02-03T12:00:00Z") && added.synced === "written in Obsidian", "new dated entry created with its date");

// a file with no Log heading must not delete the log
reset(); put("e1", "log", "kept", "kept", 10);
r = await applyNote(db, "c", "k", parseNote("---\n---\n# A\n\n## Sleep\n\n6 hours\n"));
ok(get("e1")?.body === "kept", "no Log heading: log untouched");

// Ledger's own export parses back to no change
reset(); put("k:c:injuries", "injuries", "ACL # 2019\n# looks like a heading", "ACL # 2019\n# looks like a heading"); put("e1", "log", "hello", "hello", 1765000000000);
const md = clientMarkdown({ name: "A", email: "a@b.c", data: {}, forms: [], notes: sql.prepare("SELECT id, section, body, created, updated FROM client_notes").all() });
r = await applyNote(db, "c", "k", parseNote(md));
ok(!r.changed, "own export round-trips with no change");
if (bad) { console.log(`${bad} failed`); process.exit(1); } console.log("vault sync tests ok");

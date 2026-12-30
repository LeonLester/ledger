// Builds a Ledger backup from a CSV exported by another logger (columns Exercise, Caregory, Muscles, Weight, Reps, Hours, Minutes, Seconds, Distance, Calories, Date, Note, Warmup).
// It rewrites the rows as FitNotes rows and uses Ledger's own FitNotes builder. Rows with no reps (the Spinning rides) are skipped and counted, not guessed.
// Usage: esbuild scripts/adela-to-ledger.ts --bundle --platform=node --format=esm --outfile=.adela.mjs && node .adela.mjs <in.csv> <out.json>
import { readFileSync, writeFileSync } from "node:fs";
import { buildFitNotes, parseCsv, parseFitNotes } from "../src/lib/fitnotes";
import type { Settings } from "../src/types";

const [inp, out] = process.argv.slice(2);
const t = parseCsv(readFileSync(inp, "utf8").replace(/\r\n?/g, "\n")).filter((r) => r.length > 1);
const h = t[0].map((x) => x.trim().toLowerCase());
const ix = (n: string) => h.indexOf(n);
const [ci, cc, cw, cr, cd, cn, cwu] = ["exercise", "caregory", "weight", "reps", "date", "note", "warmup"].map(ix);
if ([ci, cc, cw, cr, cd].some((i) => i < 0)) throw new Error("columns not found: " + h.join(","));
const q = (s: string) => /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
const warm = t.slice(1).filter((r) => (r[cwu] ?? "0") !== "0").length;
const lines = ["Date,Exercise,Category,Weight,Weight Unit,Reps,Distance,Distance Unit,Time,Comment"];
// the export lists the newest set first: put the sets back in the order they were done
const body = t.slice(1).map((r, i) => ({ r, i })).sort((a, b) => (a.r[cd] < b.r[cd] ? -1 : a.r[cd] > b.r[cd] ? 1 : b.i - a.i)).map((x) => x.r);
for (const r of body) lines.push([r[cd], r[ci], r[cc], r[cw], "kgs", r[cr], "", "", "", r[cn] ?? ""].map((x) => q(x ?? "")).join(","));
const p = parseFitNotes(lines.join("\n"));
const b = buildFitNotes(p, {}, { athleteId: "me", mesoId: "adela" });
b.meso.name = "Adela history";
const settings: Settings = { athleteId: "me", mode: "feedback", unit: "kg", bar: 20, plates: [25, 20, 15, 10, 5, 2.5, 1.25], restSec: 150, theme: "auto", mesoStart: null, activeMeso: "adela", week: b.summary.weeks, effort: "rir", onboarded: true } as Settings;
writeFileSync(out, JSON.stringify({ app: "ledger", version: 1, exported: new Date().toISOString(), settings, mesos: [b.meso], sessions: b.sessions, feedback: [], adjustments: [], bodyweight: [], body: [], pains: [], library: b.library }));
console.log(JSON.stringify({ ...b.summary, warmupRows: warm, unknownMuscle: Object.values(b.library).filter((x) => x.muscle === "Unknown").length }));

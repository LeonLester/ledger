import type { TimedBlock } from "../types";

/** One stretch of the clock: getting ready, working or resting. */
export interface Phase { block: number; kind: "prep" | "work" | "rest"; label: string; sec: number; round: number; rounds: number; /** seconds from the start of the whole run */ at: number }

/** Length of a block in seconds. No rest after the last round. */
export const blockSec = (b: Pick<TimedBlock, "prep" | "work" | "rest" | "rounds">) => b.prep + b.rounds * b.work + Math.max(0, b.rounds - 1) * b.rest;

/** The clock for the chosen blocks, one after the other. Blocks are referred to by their place in the list. */
export function phases(blocks: TimedBlock[], which: number[] = blocks.map((_, i) => i)): Phase[] {
  const out: Phase[] = []; let at = 0;
  const push = (p: Omit<Phase, "at">) => { if (p.sec > 0) { out.push({ ...p, at }); at += p.sec; } };
  for (const i of which) {
    const b = blocks[i]; if (!b) continue;
    push({ block: i, kind: "prep", label: "Get ready", sec: b.prep, round: 0, rounds: b.rounds });
    for (let r = 1; r <= b.rounds; r++) {
      push({ block: i, kind: "work", label: b.workLabel || "Work", sec: b.work, round: r, rounds: b.rounds });
      if (r < b.rounds) push({ block: i, kind: "rest", label: b.restLabel || "Rest", sec: b.rest, round: r, rounds: b.rounds });
    }
  }
  return out;
}

/** The phase that is running after `elapsed` seconds, its index and the seconds left in it. Null when the run is over. */
export function phaseAt(list: Phase[], elapsed: number): { i: number; p: Phase; left: number } | null {
  for (let i = 0; i < list.length; i++) { const p = list[i]; if (elapsed < p.at + p.sec) return { i, p, left: p.at + p.sec - elapsed }; }
  return null;
}

/** 90 -> 1:30, 3600 -> 60:00 */
export const clock = (s: number) => { const t = Math.max(0, Math.round(s)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`; };
/** 90 -> 1 min 30 s, 45 -> 45 s, 1800 -> 30 min */
export const spoken = (s: number) => { const t = Math.round(s); const m = Math.floor(t / 60), r = t % 60; return m && r ? `${m} min ${r} s` : m ? `${m} min` : `${r} s`; };
/** "1:30", "90" or "1m30" -> seconds, null when it is not a time */
export function parseClock(text: string): number | null {
  const t = text.trim().toLowerCase(); if (!t) return null;
  let m = /^(\d+):(\d{1,2})$/.exec(t); if (m) return Number(m[1]) * 60 + Number(m[2]);
  m = /^(\d+)\s*m(?:in)?\s*(\d+)?\s*s?$/.exec(t); if (m) return Number(m[1]) * 60 + Number(m[2] ?? 0);
  m = /^(\d+)\s*s?$/.exec(t); return m ? Number(m[1]) : null;
}

let n = 0;
export const newBlock = (p: Partial<TimedBlock> = {}): TimedBlock => ({ id: `b${Date.now().toString(36)}${(n++).toString(36)}`, name: "Block", prep: 5, work: 30, rest: 0, rounds: 1, ...p });

/** Starting points. Each gives a list of blocks to edit. */
export const PRESETS: { id: string; name: string; hint: string; blocks: () => TimedBlock[] }[] = [
  { id: "pnf", name: "PNF stretching", hint: "10 s contract, 5 s relax, 5 rounds per stretch", blocks: () => [newBlock({ name: "Stretch 1", work: 10, rest: 5, rounds: 5, workLabel: "Contract", restLabel: "Relax and deepen" })] },
  { id: "intervals", name: "Intervals", hint: "30 s hard, 30 s easy, 10 rounds", blocks: () => [newBlock({ name: "Intervals", prep: 10, work: 30, rest: 30, rounds: 10, workLabel: "Hard", restLabel: "Easy" })] },
  { id: "steady", name: "Steady cardio", hint: "One block of 30 minutes", blocks: () => [newBlock({ name: "Steady cardio", prep: 5, work: 1800, rest: 0, rounds: 1, workLabel: "Go", mode: "other" })] },
  { id: "treadmill", name: "Treadmill", hint: "30 minutes, log speed, incline, heart rate, RPE", blocks: () => [newBlock({ name: "Treadmill", prep: 5, work: 1800, rest: 0, rounds: 1, workLabel: "Go", mode: "run" })] },
  { id: "bike", name: "Bike", hint: "30 minutes, log watts, cadence, heart rate, RPE", blocks: () => [newBlock({ name: "Bike", prep: 5, work: 1800, rest: 0, rounds: 1, workLabel: "Go", mode: "bike" })] },
  { id: "rower", name: "Rower", hint: "20 minutes, log distance, watts, stroke rate", blocks: () => [newBlock({ name: "Rower", prep: 5, work: 1200, rest: 0, rounds: 1, workLabel: "Go", mode: "row" })] },
  { id: "tabata", name: "Tabata", hint: "20 s on, 10 s off, 8 rounds", blocks: () => [newBlock({ name: "Tabata", prep: 10, work: 20, rest: 10, rounds: 8, workLabel: "Go", restLabel: "Rest" })] },
  { id: "hold", name: "Static holds", hint: "30 s hold, 10 s switch, 4 rounds", blocks: () => [newBlock({ name: "Hold 1", work: 30, rest: 10, rounds: 4, workLabel: "Hold", restLabel: "Switch" })] },
  { id: "blank", name: "Start empty", hint: "Add your own blocks", blocks: () => [newBlock({ name: "Block 1" })] },
];

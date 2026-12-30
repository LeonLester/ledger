import type { PlanSession, RirType } from "../types";
import { relabel } from "./groups";
import { rirForType } from "./rir";
import { setsForWeek } from "./volplan";
export { relabel };

const typed = (it: { rirType?: string }, week: number, weeks: number, deload: boolean, types: RirType[]) => { const t = it.rirType ? types.find((x) => x.id === it.rirType) : undefined; return t ? rirForType(t, week, weeks, deload) : undefined; };

/** Expands one template week into a whole block: RIR moves from `rirStart` to `rirEnd`, optional deload week. */
export function expand(base: PlanSession[], weeks: number, rirStart: number, rirEnd: number, deload: boolean, types: RirType[] = []): { week: number; sessions: PlanSession[] }[] {
  return Array.from({ length: weeks }, (_, w) => {
    const last = deload && weeks > 1 && w === weeks - 1;
    const build = deload && weeks > 2 ? weeks - 1 : weeks;
    const rir = last ? Math.max(rirStart, 3) + 1 : Math.round(rirStart + ((rirEnd - rirStart) * w) / Math.max(1, build - 1));
    return { week: w + 1, sessions: base.map((s) => ({ name: s.name.trim() || "Session", items: relabel(s.items.filter((it) => it.exercise.trim()).map((it) => ({ ...it, exercise: it.exercise.trim(), sets: it.setsEnd != null ? setsForWeek(it, w + 1, weeks, deload) : last ? Math.max(1, Math.ceil(it.sets / 2)) : it.sets, rir: typed(it, w + 1, weeks, deload, types) ?? rir }))) })) };
  });
}


export interface Row { day: string; session: string; emphasis: string }
const REST = "Rest";

/** Like expand, but the weekday layout drives the week: a session placed on several days becomes "Name 1", "Name 2" with the same
 *  exercises, and an optional second layout is used on even weeks (a two week rotation such as A/B days one after another). */
export function expandLayouts(base: PlanSession[], weeks: number, rirStart: number, rirEnd: number, deload: boolean, a: Row[], b: Row[] | null, types: RirType[] = []):
  { weeks: { week: number; sessions: PlanSession[]; split?: Row[] }[]; split: Row[] } {
  const flat = expand(base, weeks, rirStart, rirEnd, deload, types);
  const rotating = !!b;
  const build = (layout: Row[], w: (typeof flat)[number]) => {
    const rows = layout.filter((r) => r.session !== REST && w.sessions.some((s) => s.name === r.session.trim()));
    const total: Record<string, number> = {}; for (const r of rows) total[r.session.trim()] = (total[r.session.trim()] ?? 0) + 1;
    const seen: Record<string, number> = {};
    const named = new Map<Row, string>(); const sessions: PlanSession[] = [];
    for (const r of rows) {
      const n = r.session.trim(); const idx = (seen[n] = (seen[n] ?? 0) + 1);
      const name = total[n] > 1 ? `${n} ${idx}` : n;
      named.set(r, name);
      sessions.push({ name, items: w.sessions.find((s) => s.name === n)!.items.map((it) => ({ ...it })) });
    }
    const split = layout.map((r) => (named.has(r) ? { ...r, session: named.get(r)! } : { ...r, session: REST }));
    const repeats = Object.values(total).some((c) => c > 1);
    return { sessions, split, repeats };
  };
  const out = flat.map((w) => {
    const L = build(rotating && w.week % 2 === 0 ? b! : a, w);
    return { week: w.week, sessions: L.sessions, ...(rotating || L.repeats ? { split: L.split } : {}) };
  });
  const first = build(a, flat[0]);
  return { weeks: out, split: first.split };
}

/**
 * The sessions of one week, grouped the way a layout names them. A session placed on several days is stored as "U1 1", "U1 2" with the same
 * exercises, so those two are one group named "U1". A session that has no twin keeps its own name.
 */
export function sessionBases(sessions: PlanSession[]): { items: Map<string, PlanSession["items"]>; baseOf: Map<string, string> } {
  const cand = new Map<string, PlanSession[]>();
  for (const s of sessions) { const m = /^(.*\S) (\d+)$/.exec(s.name); const k = m ? m[1] : s.name; cand.set(k, [...(cand.get(k) ?? []), s]); }
  const items = new Map<string, PlanSession["items"]>(), baseOf = new Map<string, string>();
  for (const [k, g] of cand) {
    const twins = g.length > 1 && g.every((s) => s.name !== k && JSON.stringify(s.items) === JSON.stringify(g[0].items));
    if (twins) { items.set(k, g[0].items); for (const s of g) baseOf.set(s.name, k); }
    else for (const s of g) { items.set(s.name, s.items); baseOf.set(s.name, s.name); }
  }
  return { items, baseOf };
}

/**
 * Keeps twin sessions ("Upper 1 1" and "Upper 1 2") the same after an edit. `original` is the week as it was, `edited` the same sessions in the same order after the
 * lifter changed them. When exactly one twin of a group differs from the original, its exercises are copied onto the others. When the twins were edited in different
 * ways, or sessions were added or removed, nothing is copied, so a deliberate difference is never overwritten.
 */
export function syncTwins(original: PlanSession[], edited: PlanSession[]): { sessions: PlanSession[]; synced: string[] } {
  if (original.length !== edited.length) return { sessions: edited, synced: [] };
  const { baseOf } = sessionBases(original);
  const groups = new Map<string, number[]>();
  original.forEach((s, i) => { const b = baseOf.get(s.name); if (b && b !== s.name) groups.set(b, [...(groups.get(b) ?? []), i]); });
  const same = (a: PlanSession["items"], b: PlanSession["items"]) => JSON.stringify(a) === JSON.stringify(b);
  const out = edited.map((s) => ({ ...s }));
  const synced: string[] = [];
  for (const [base, idx] of groups) {
    if (idx.length < 2) continue;
    const changed = idx.filter((i) => !same(original[i].items, edited[i].items));
    if (changed.length !== 1) continue;
    const src = edited[changed[0]].items;
    for (const i of idx) if (i !== changed[0]) { out[i] = { ...out[i], items: JSON.parse(JSON.stringify(src)) }; synced.push(edited[i].name); }
    void base;
  }
  return { sessions: out, synced };
}

/** A week's layout with each session given by its group name ("U1 2" becomes "U1"), the form the layout editor and `alternateWeeks` work in. */
export function baseLayout(rows: Row[], sessions: PlanSession[]): Row[] {
  const { baseOf } = sessionBases(sessions);
  return rows.map((r) => ({ ...r, session: r.session === REST ? REST : baseOf.get(r.session.trim()) ?? r.session }));
}

/**
 * Gives a program that is already running an alternating layout: `a` on odd weeks and `b` on even weeks, from week `from` on. Each week's
 * sessions are rebuilt from its own exercises, so a session that appears on two days becomes "Name 1" and "Name 2". A week that has logged
 * sessions is only touched when the new layout uses the same session names (the days change, nothing logged is lost); otherwise it is kept.
 */
export function alternateWeeks(weeks: { week: number; sessions: PlanSession[]; split?: Row[] }[], a: Row[], b: Row[], from: number, logged: (week: number) => boolean):
  { weeks: { week: number; sessions: PlanSession[]; split?: Row[] }[]; changed: number[]; kept: number[] } {
  const changed: number[] = [], kept: number[] = [];
  const out = weeks.map((w) => {
    if (w.week < from) return w;
    const layout = w.week % 2 === 0 ? b : a;
    const { items, baseOf } = sessionBases(w.sessions);
    const baseName = (n: string) => (items.has(n.trim()) ? n.trim() : baseOf.get(n.trim()));
    const rows = layout.filter((r) => r.session !== REST && baseName(r.session));
    const total: Record<string, number> = {}; for (const r of rows) { const k = baseName(r.session)!; total[k] = (total[k] ?? 0) + 1; }
    const seen: Record<string, number> = {}, named = new Map<Row, string>(), sessions: PlanSession[] = [];
    for (const r of rows) {
      const k = baseName(r.session)!, idx = (seen[k] = (seen[k] ?? 0) + 1), name = total[k] > 1 ? `${k} ${idx}` : k;
      named.set(r, name);
      sessions.push({ ...(w.sessions.find((s) => baseOf.get(s.name) === k) ?? { name }), name, items: items.get(k)!.map((it) => ({ ...it })) });
    }
    if (logged(w.week) && [...sessions.map((s) => s.name)].sort().join("|") !== w.sessions.map((s) => s.name).sort().join("|")) { kept.push(w.week); return w; }
    changed.push(w.week);
    return { ...w, sessions, split: layout.map((r) => ({ ...r, session: named.get(r) ?? REST })) };
  });
  return { weeks: out, changed, kept };
}

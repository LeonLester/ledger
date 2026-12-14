/**
 * Letters follow the workbook: the same letter means one superset, the number is the order inside it (A1, A2, B1).
 * A number can carry a second one, A1.1 and A1.2: two exercises that make up one set of the superset, done back to back.
 */
export const prefix = (l: string) => l.replace(/\d+(?:\.\d+)?$/, "");

interface L { letter: string }

/** "A1.2" is group A, set 1, exercise 2 of that set. s is null when the set has no second number. */
export function parseLetter(l: string): { p: string; n: number; s: number | null } {
  const m = /(\d+)(?:\.(\d+))?$/.exec(l);
  return { p: prefix(l), n: m ? +m[1] : 0, s: m && m[2] != null ? +m[2] : null };
}

/** Where each item sits: its group, the set inside the group, and its place inside that set. Items of one set are neighbours with the same number and a second number. */
function layout(items: L[]): { grp: number; slot: number; sub: number }[] {
  const out: { grp: number; slot: number; sub: number }[] = [];
  let grp = -1, slot = 0, sub = 0, pk: string | null = null, pn = -1, pSub = false;
  items.forEach((it, i) => {
    const { p, n, s } = parseLetter(it.letter);
    const key = p || `\0${i}`;
    if (key !== pk) { grp++; slot = 0; sub = 0; }
    else if (s != null && pSub && n === pn) sub++;
    else { slot++; sub = 0; }
    pk = key; pn = n; pSub = s != null;
    out.push({ grp, slot, sub });
  });
  return out;
}

/** Renumbers a list: consecutive items sharing a letter stay one group, every other item starts its own. Items sharing a number and a second number stay one set. */
export function relabel<T extends L>(items: T[]): T[] {
  const lay = layout(items);
  const size = new Map<string, number>();
  lay.forEach((l) => size.set(`${l.grp}:${l.slot}`, (size.get(`${l.grp}:${l.slot}`) ?? 0) + 1));
  return items.map((it, i) => {
    const { grp, slot, sub } = lay[i];
    return { ...it, letter: `${String.fromCharCode(65 + grp)}${slot + 1}${size.get(`${grp}:${slot}`)! > 1 ? `.${sub + 1}` : ""}` };
  });
}

/** One past the last item of the set that item j starts or sits in, counting from j. */
function setEnd(a: L[], j: number): number {
  const x = parseLetter(a[j].letter);
  if (x.s == null) return j + 1;
  let k = j + 1;
  while (k < a.length) { const y = parseLetter(a[k].letter); if (y.p !== x.p || y.n !== x.n || y.s == null) break; k++; }
  return k;
}

/** Link item j with the one before it (superset), or split it and the rest of its group off. A set of two or more exercises moves as one. */
export function linkPrev<T extends L>(items: T[], j: number, link: boolean): T[] {
  const a = items.map((x) => ({ ...x }));
  if (link) {
    if (j < 1) return relabel(a);
    let p = prefix(a[j - 1].letter);
    if (!p) { p = "~g"; a[j - 1].letter = p; }
    const end = setEnd(a, j);
    for (let k = j; k < end; k++) a[k].letter = end - j > 1 ? `${p}9999.${k - j + 1}` : p;
  } else {
    const p = prefix(a[j].letter);
    for (let k = j; k < a.length && prefix(a[k].letter) === p; k++) a[k].letter = `~${a[k].letter.slice(prefix(a[k].letter).length)}`;
  }
  return relabel(a);
}

/** Make item j (with the rest of its set) part of the set above it, A1.1 then A1.2, or split it off as a set of its own in the same superset. */
export function joinPrev<T extends L>(items: T[], j: number, join: boolean): T[] {
  const a = items.map((x) => ({ ...x }));
  if (j < 1) return relabel(a);
  const end = setEnd(a, j);
  if (join) {
    const lay = layout(a);
    if (lay[j].grp === lay[j - 1].grp && lay[j].slot === lay[j - 1].slot) return relabel(a);
    const prev = parseLetter(a[j - 1].letter);
    const p = prev.p || "~g", n = prev.n || 1;
    if (prev.s == null) a[j - 1].letter = `${p}${n}.1`;
    const s0 = prev.s ?? 1;
    for (let k = j; k < end; k++) a[k].letter = `${p}${n}.${s0 + 1 + (k - j)}`;
  } else {
    if (parseLetter(a[j].letter).s == null) return relabel(a);
    const p = prefix(a[j].letter);
    for (let k = j; k < end; k++) a[k].letter = `${p}9999.${k - j + 1}`;
  }
  return relabel(a);
}

export interface Run { first: boolean; last: boolean; size: number; pos: number; /** the set inside the group, from 0 */ slot: number; /** sets in the group */ slots: number; /** place inside its set, from 0 */ sub: number; /** exercises in its set */ subs: number }

/** For each index: its position in a superset run. size is 1 for a normal exercise. */
export function runs(items: L[]): Run[] {
  const lay = layout(items);
  const g = new Map<number, { n: number; slots: number }>();
  const sl = new Map<string, number>();
  lay.forEach((l) => {
    const x = g.get(l.grp) ?? { n: 0, slots: 0 };
    x.n++; x.slots = Math.max(x.slots, l.slot + 1); g.set(l.grp, x);
    sl.set(`${l.grp}:${l.slot}`, (sl.get(`${l.grp}:${l.slot}`) ?? 0) + 1);
  });
  const seen = new Map<number, number>();
  return lay.map((l) => {
    const pos = seen.get(l.grp) ?? 0; seen.set(l.grp, pos + 1);
    const x = g.get(l.grp)!;
    return { first: pos === 0, last: pos === x.n - 1, size: x.n, pos, slot: l.slot, slots: x.slots, sub: l.sub, subs: sl.get(`${l.grp}:${l.slot}`)! };
  });
}

/**
 * The order one superset is done in, from the number of sets of each member in letter order.
 * Round 1 is the first set of every member, round 2 the second set of every member that still has one, and so on, so a member with fewer sets drops out of the later rounds.
 * Rest comes after the step that has end set.
 */
export function roundOrder(counts: number[]): { m: number; set: number; round: number; end: boolean }[] {
  const out: { m: number; set: number; round: number; end: boolean }[] = [];
  const rounds = Math.max(0, ...counts);
  for (let r = 0; r < rounds; r++) {
    const start = out.length;
    counts.forEach((c, m) => { if (c > r) out.push({ m, set: r, round: r, end: false }); });
    if (out.length > start) out[out.length - 1].end = true;
  }
  return out;
}

/** Colours follow the Log 4 legend in the training workbook: chest peach, back blue, shoulders yellow, biceps green, triceps lilac, forearms peach, quads teal, hamstrings and glutes pink, adductors grey. */
let custom: Record<string, string> = {};
/** the lifter's own colours per muscle group; they win over the built-in ones */
export const setMuscleColors = (c?: Record<string, string>) => { custom = c ?? {}; };
export function muscleColor(m: string): string {
  if (custom[m]) return custom[m];
  if (/^Chest|^(Upper|Lower) Chest/.test(m)) return "#f4b183";
  if (/^(Mid Back|Back|Lats|Lumbar|Upper Back|Traps|Rhomboids|Teres|Quadratus)/.test(m)) return "#9dc3e6";
  if (/^(Shoulders|Rotator)/.test(m)) return "#ffd966";
  if (/^Biceps Femoris/.test(m)) return "#f7a8c4";
  if (/^(Biceps|Brachialis)/.test(m)) return "#a9d18e";
  if (/^Triceps/.test(m)) return "#c9a0dc";
  if (/^(Wrist|Forearm|Brachioradialis)/.test(m)) return "#f8cbad";
  if (/^(Quads|Rectus Femoris|Vastus)/.test(m)) return "#8fd3c8";
  if (/^(Hamstrings|Semitendinosus|Glute|Erectors|Abductors)/.test(m)) return "#f7a8c4";
  if (/^Adductors/.test(m)) return "#bfbfbf";
  if (/^(Abs|Upper Abs|Lower Abs|Obliques|Transverse|Serratus|Hip Flexors)/.test(m)) return "#cbd5a1";
  if (/^(Calves|Gastrocnemius|Soleus|Tibialis)/.test(m)) return "#c4b08f";
  if (/^Neck/.test(m)) return "#b8c4d0";
  return "#d5a6bd";
}

/** Moves the group (a superset moves whole) that holds item idx one group up or down. Letters are left as they are. */
export function moveGroup<T extends L>(items: T[], idx: number, dir: -1 | 1): T[] {
  const r = runs(items);
  const groups: T[][] = [];
  let at = 0;
  items.forEach((e, i) => { if (r[i].first) groups.push([]); groups[groups.length - 1].push(e); if (i === idx) at = groups.length - 1; });
  const to = at + dir;
  if (to < 0 || to >= groups.length) return items;
  [groups[at], groups[to]] = [groups[to], groups[at]];
  return groups.flat();
}

/** Letters follow the workbook: the same letter means one superset, the number is the order inside it (A1, A2, B1). */
export const prefix = (l: string) => l.replace(/\d+$/, "");

interface L { letter: string }

/** Renumbers a list: consecutive items sharing a letter stay one group, every other item starts its own. */
export function relabel<T extends L>(items: T[]): T[] {
  let g = -1, n = 0, prev: string | null = null;
  return items.map((it, i) => {
    const key = prefix(it.letter) || `\0${i}`;
    if (key !== prev) { g++; n = 0; prev = key; }
    n++;
    return { ...it, letter: `${String.fromCharCode(65 + g)}${n}` };
  });
}

/** Link item j with the one before it (superset), or split it and the rest of its group off. */
export function linkPrev<T extends L>(items: T[], j: number, link: boolean): T[] {
  const a = items.map((x) => ({ ...x }));
  if (link) {
    if (j < 1) return relabel(a);
    let p = prefix(a[j - 1].letter);
    if (!p) { p = "~g"; a[j - 1].letter = p; }
    a[j].letter = p;
  } else {
    const p = prefix(a[j].letter);
    for (let k = j; k < a.length && prefix(a[k].letter) === p; k++) a[k].letter = "~";
  }
  return relabel(a);
}

/** For each index: its position in a superset run. size is 1 for a normal exercise. */
export function runs(items: L[]): { first: boolean; last: boolean; size: number; pos: number }[] {
  const out = items.map(() => ({ first: true, last: true, size: 1, pos: 0 }));
  let i = 0;
  while (i < items.length) {
    const p = prefix(items[i].letter);
    let j = i + 1;
    if (p) while (j < items.length && prefix(items[j].letter) === p) j++;
    for (let k = i; k < j; k++) out[k] = { first: k === i, last: k === j - 1, size: j - i, pos: k - i };
    i = j;
  }
  return out;
}

/** Colours follow the Log 4 legend in the training workbook: chest peach, back blue, shoulders yellow, biceps green, triceps lilac, forearms peach, quads teal, hamstrings and glutes pink, adductors grey. */
export function muscleColor(m: string): string {
  if (/^Chest/.test(m)) return "#f4b183";
  if (/^(Mid Back|Back|Lats|Lumbar)/.test(m)) return "#9dc3e6";
  if (/^Shoulders/.test(m)) return "#ffd966";
  if (/^Biceps/.test(m)) return "#a9d18e";
  if (/^Triceps/.test(m)) return "#c9a0dc";
  if (/^(Wrist|Forearm|Brachioradialis)/.test(m)) return "#f8cbad";
  if (m === "Quads") return "#8fd3c8";
  if (/^(Hamstrings|Glutes|Erectors)/.test(m)) return "#f7a8c4";
  if (/^Adductors/.test(m)) return "#bfbfbf";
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

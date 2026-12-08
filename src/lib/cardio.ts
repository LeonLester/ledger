import type { TimedBlock } from "../types";

export type BlockResult = NonNullable<TimedBlock["result"]>;
export type MetricKey = "km" | "speed" | "incline" | "watts" | "rpm" | "bpm" | "maxBpm" | "rpe" | "kcal" | "level";

/** Every number you can note for a cardio block. `dec` is how many decimals make sense when showing it. */
export const METRICS: Record<MetricKey, { label: string; unit: string; min: number; max: number; dec: number; int?: boolean }> = {
  km: { label: "Distance", unit: "km", min: 0, max: 999, dec: 2 },
  speed: { label: "Average speed", unit: "km/h", min: 0, max: 80, dec: 1 },
  incline: { label: "Incline", unit: "%", min: 0, max: 40, dec: 1 },
  watts: { label: "Average power", unit: "W", min: 0, max: 2500, dec: 0, int: true },
  rpm: { label: "Cadence", unit: "rpm", min: 0, max: 250, dec: 0, int: true },
  bpm: { label: "Average heart rate", unit: "bpm", min: 30, max: 250, dec: 0, int: true },
  maxBpm: { label: "Peak heart rate", unit: "bpm", min: 30, max: 250, dec: 0, int: true },
  rpe: { label: "RPE", unit: "/10", min: 1, max: 10, dec: 1 },
  kcal: { label: "Calories", unit: "kcal", min: 0, max: 9999, dec: 0, int: true },
  level: { label: "Resistance level", unit: "", min: 0, max: 99, dec: 1 },
};

/** The kind of machine or activity. It decides which numbers are offered first. */
export const CARDIO_MODES: { id: string; name: string; metrics: MetricKey[] }[] = [
  { id: "run", name: "Treadmill, run or walk", metrics: ["km", "speed", "incline", "bpm", "maxBpm", "rpe", "kcal"] },
  { id: "bike", name: "Bike", metrics: ["watts", "rpm", "km", "level", "bpm", "maxBpm", "rpe", "kcal"] },
  { id: "row", name: "Rower or ski erg", metrics: ["km", "watts", "rpm", "bpm", "maxBpm", "rpe", "kcal"] },
  { id: "cross", name: "Elliptical or stairs", metrics: ["level", "km", "rpm", "bpm", "maxBpm", "rpe", "kcal"] },
  { id: "other", name: "Other", metrics: ["km", "bpm", "maxBpm", "rpe", "kcal"] },
];
export const modeOf = (id?: string) => CARDIO_MODES.find((m) => m.id === id);
export const ALL_METRICS = Object.keys(METRICS) as MetricKey[];

/** Average speed in km/h worked out from distance and time, or null when either is missing. */
export const speedOf = (r: Pick<BlockResult, "sec" | "km">) => (r.km && r.sec > 0 ? r.km / (r.sec / 3600) : null);
/** Pace as min:sec per km, or null. */
export function paceOf(r: Pick<BlockResult, "sec" | "km">): string | null {
  if (!r.km || r.sec <= 0) return null;
  const s = Math.round(r.sec / r.km);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")} /km`;
}

const num = (n: number, dec: number) => String(Number(n.toFixed(dec)));
/** One metric as text, "142 bpm", "RPE 7". */
export function showMetric(k: MetricKey, v: number): string {
  const m = METRICS[k];
  if (k === "rpe") return `RPE ${num(v, m.dec)}`;
  if (k === "level") return `level ${num(v, m.dec)}`;
  if (k === "maxBpm") return `peak ${num(v, m.dec)} ${m.unit}`;
  if (k === "incline") return `${num(v, m.dec)}% incline`;
  return `${num(v, m.dec)} ${m.unit}`;
}

/** What a finished block looks like in one line: "30 min, 5.2 km, 10.4 km/h, 142 bpm, RPE 6". Speed comes from distance and time when it was not typed in. */
export function resultLine(r: BlockResult): string {
  const parts = [`${Math.round(r.sec / 60)} min`];
  const typed = { ...r } as Partial<Record<MetricKey, number>>;
  if (typed.speed == null) { const s = speedOf(r); if (s != null) typed.speed = s; }
  for (const k of ALL_METRICS) { const v = typed[k]; if (v != null) parts.push(showMetric(k, v)); }
  return parts.join(", ");
}

/** The latest finished block with the same name and machine type before this session, to show "last time". */
export function lastResult(blocks: { block: TimedBlock; at: number }[], b: TimedBlock): BlockResult | null {
  let best: { r: BlockResult; at: number } | null = null;
  for (const x of blocks) {
    if (x.block.id === b.id || !x.block.result) continue;
    if (x.block.name.trim().toLowerCase() !== b.name.trim().toLowerCase() || (x.block.mode ?? "") !== (b.mode ?? "")) continue;
    if (!best || x.at > best.at) best = { r: x.block.result, at: x.at };
  }
  return best?.r ?? null;
}

import type { BodyLog, Pain } from "../types";

export type BodyKey = "kg" | "restHr" | "hrv" | "sleepH" | "bf" | "steps" | "neck" | "shoulders" | "chest" | "waist" | "hips" | "armL" | "armR" | "forearmL" | "forearmR" | "thighL" | "thighR" | "calfL" | "calfR";

export interface BodyField { key: BodyKey; label: string; unit: string; min: number; max: number; dec: number; group: "daily" | "tape" }

/** Every number you can note for a day. Daily ones first, then tape measurements in cm. */
export const BODY_FIELDS: BodyField[] = [
  { key: "kg", label: "Weight", unit: "kg", min: 20, max: 400, dec: 1, group: "daily" },
  { key: "restHr", label: "Morning heart rate", unit: "bpm", min: 25, max: 200, dec: 0, group: "daily" },
  { key: "hrv", label: "HRV", unit: "ms", min: 1, max: 400, dec: 0, group: "daily" },
  { key: "sleepH", label: "Sleep", unit: "h", min: 0, max: 24, dec: 1, group: "daily" },
  { key: "bf", label: "Body fat", unit: "%", min: 2, max: 70, dec: 1, group: "daily" },
  { key: "steps", label: "Steps", unit: "", min: 0, max: 200000, dec: 0, group: "daily" },
  { key: "neck", label: "Neck", unit: "cm", min: 15, max: 80, dec: 1, group: "tape" },
  { key: "shoulders", label: "Shoulders", unit: "cm", min: 60, max: 200, dec: 1, group: "tape" },
  { key: "chest", label: "Chest", unit: "cm", min: 50, max: 220, dec: 1, group: "tape" },
  { key: "waist", label: "Waist", unit: "cm", min: 40, max: 220, dec: 1, group: "tape" },
  { key: "hips", label: "Hips", unit: "cm", min: 50, max: 220, dec: 1, group: "tape" },
  { key: "armL", label: "Left arm", unit: "cm", min: 15, max: 80, dec: 1, group: "tape" },
  { key: "armR", label: "Right arm", unit: "cm", min: 15, max: 80, dec: 1, group: "tape" },
  { key: "forearmL", label: "Left forearm", unit: "cm", min: 12, max: 60, dec: 1, group: "tape" },
  { key: "forearmR", label: "Right forearm", unit: "cm", min: 12, max: 60, dec: 1, group: "tape" },
  { key: "thighL", label: "Left thigh", unit: "cm", min: 25, max: 120, dec: 1, group: "tape" },
  { key: "thighR", label: "Right thigh", unit: "cm", min: 25, max: 120, dec: 1, group: "tape" },
  { key: "calfL", label: "Left calf", unit: "cm", min: 15, max: 80, dec: 1, group: "tape" },
  { key: "calfR", label: "Right calf", unit: "cm", min: 15, max: 80, dec: 1, group: "tape" },
];
export const FIELD = Object.fromEntries(BODY_FIELDS.map((f) => [f.key, f])) as Record<BodyKey, BodyField>;
export const BODY_KEYS = BODY_FIELDS.map((f) => f.key);

/** The day's row with the new values merged in. A null clears a number. Returns null when nothing is left, so the day can be dropped. */
export function mergeBody(prev: BodyLog | undefined, athleteId: string, date: string, patch: Partial<Record<BodyKey, number | null>> & { note?: string | null }, now = Date.now()): BodyLog | null {
  const row: Record<string, unknown> = { ...(prev ?? {}), id: date, athleteId, date, updated: now };
  if ("note" in patch) { const t = (patch.note ?? "").trim().slice(0, 500); if (t) row.note = t; else delete row.note; }
  for (const f of BODY_FIELDS) {
    if (!(f.key in patch)) continue;
    const v = patch[f.key];
    if (v == null || !Number.isFinite(v) || v < f.min || v > f.max) delete row[f.key]; else row[f.key] = Math.round(v * 10 ** f.dec) / 10 ** f.dec;
  }
  return BODY_KEYS.some((k) => row[k] != null) || row.note ? (row as unknown as BodyLog) : null;
}

/** The series for one number, oldest first, skipping days without it. */
export const seriesOf = (rows: BodyLog[], key: BodyKey) => [...rows].filter((r) => r[key] != null).sort((a, b) => a.date.localeCompare(b.date)).map((r) => ({ date: r.date, v: r[key] as number }));

/** Average of the last `n` calendar days up to each point, so a noisy daily weight shows its trend. */
export function rolling(pts: { date: string; v: number }[], n = 7) {
  const day = (d: string) => Math.round(new Date(d + "T12:00:00").getTime() / 864e5);
  return pts.map((p) => { const lo = day(p.date) - n + 1; const w = pts.filter((q) => day(q.date) >= lo && day(q.date) <= day(p.date)); return { date: p.date, v: w.reduce((a, q) => a + q.v, 0) / w.length }; });
}

/** Latest value and how far it moved from the value `days` earlier (or the first one if the history is shorter). */
export function change(pts: { date: string; v: number }[], days = 30) {
  if (!pts.length) return null;
  const last = pts[pts.length - 1];
  const cut = new Date(new Date(last.date + "T12:00:00").getTime() - days * 864e5).toISOString().slice(0, 10);
  const base = [...pts].reverse().find((p) => p.date <= cut) ?? pts[0];
  return { latest: last.v, date: last.date, delta: base === last ? 0 : last.v - base.v, since: base.date };
}

/** Body areas offered when noting a pain. Free text is still allowed. */
export const AREAS = ["Neck", "Shoulder", "Elbow", "Wrist", "Upper back", "Lower back", "Hip", "Knee", "Ankle", "Chest", "Abs", "Glute", "Hamstring", "Quad", "Calf", "Foot", "Head"];
export const PAIN_KINDS: { id: Pain["kind"]; label: string }[] = [{ id: "pain", label: "Pain" }, { id: "tight", label: "Tightness" }, { id: "injury", label: "Injury" }, { id: "other", label: "Other" }];

export const isActive = (p: Pain) => !p.resolved;
/** Active ones first, worst first, then newest. */
export const sortPains = (list: Pain[]) => [...list].sort((a, b) => Number(isActive(b)) - Number(isActive(a)) || (isActive(a) ? b.level - a.level : 0) || b.date.localeCompare(a.date));

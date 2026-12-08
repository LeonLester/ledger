import { useRef, useState } from "react";
import type { Gray } from "../lib/barpath";
import { detectPlates, type Circle } from "../lib/detect";
import type { PickValue } from "./PointPicker";

export interface PlateMark { x: number; y: number; r: number }
/** Below this a detected circle is a guess, so it is shown as a suggestion and not taken. */
export const SURE = 0.3;

/**
 * The reference plate on a frame: found automatically, then fine tuned by hand. `edited` remembers that the user moved it, so scrubbing
 * to another frame keeps their circle and only an untouched one is searched for again.
 */
export function usePlate(defaultR: number) {
  const [circle, setCircle] = useState<PlateMark | null>(null);
  const [cands, setCands] = useState<Circle[]>([]);
  const [pick, setPick] = useState(0);
  const edited = useRef(false);
  const take = (c: Circle) => setCircle({ x: c.x, y: c.y, r: c.r });
  /** search a frame. Returns what was found. A circle the user already set is kept unless `force`. */
  const find = (g: Gray, force = false) => {
    const cs = detectPlates(g).filter((c) => c.score >= SURE * 0.8).slice(0, 3); setCands(cs); setPick(0);
    if ((force || !edited.current) && cs[0] && cs[0].score >= SURE) { take(cs[0]); edited.current = false; }
    return cs;
  };
  const next = () => { if (cands.length < 2) return; const i = (pick + 1) % cands.length; setPick(i); take(cands[i]); edited.current = false; };
  const choose = (c: Circle) => { setPick(Math.max(0, cands.indexOf(c))); take(c); edited.current = true; };
  const change = (v: PickValue) => { edited.current = true; setCircle((p) => ({ x: v.x, y: v.y, r: v.r ?? p?.r ?? defaultR })); };
  const clear = () => { setCircle(null); setCands([]); edited.current = false; };
  return { circle, cands, pick, find, next, choose, change, clear, set: setCircle };
}

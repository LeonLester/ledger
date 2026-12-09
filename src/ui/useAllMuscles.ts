import { useMemo } from "react";
import { useStore } from "../store";

/** Every muscle named in the exercise library, as primary or contributor, sorted. */
export function useAllMuscles() {
  const library = useStore((s) => s.library);
  return useMemo(() => [...new Set(Object.values(library).flatMap((d) => [d.muscle, ...Object.keys(d.contrib ?? {})]))].sort(), [library]);
}

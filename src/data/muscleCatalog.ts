/** Every muscle the library offers, by body region. Names already used by the volume sheet stay as they are; a muscle typed by hand works everywhere too. */
export const MUSCLE_REGIONS: { region: string; muscles: string[] }[] = [
  { region: "Chest", muscles: ["Chest", "Upper Chest", "Lower Chest"] },
  { region: "Back", muscles: ["Mid Back", "Lats", "Upper Back", "Traps (Upper)", "Traps (Middle)", "Traps (Lower)", "Rhomboids", "Teres Major", "Lumbar/Iliac Lats", "Erectors", "Quadratus Lumborum"] },
  { region: "Shoulders", muscles: ["Shoulders (Front)", "Shoulders (lateral)", "Shoulders (Rear)", "Rotator Cuff"] },
  { region: "Arms", muscles: ["Biceps", "Brachialis", "Brachioradialis", "Triceps", "Triceps (long head)", "Triceps (lateral head)", "Triceps (medial head)", "Triceps (elbow)", "Wrist Flexors", "Wrist Extensors", "Forearms"] },
  { region: "Core", muscles: ["Abs", "Upper Abs", "Lower Abs", "Obliques", "Transverse Abdominis", "Serratus Anterior", "Hip Flexors"] },
  { region: "Legs", muscles: ["Quads", "Rectus Femoris", "Vastus Lateralis", "Vastus Medialis", "Hamstrings", "Biceps Femoris", "Semitendinosus", "Glutes", "Glute Max", "Glute Med", "Adductors", "Abductors", "Calves", "Gastrocnemius", "Soleus", "Tibialis Anterior"] },
  { region: "Neck", muscles: ["Neck Flexors", "Neck Extensors"] },
  { region: "Mobility", muscles: ["Mobility", "Hip Mobility", "Spine Mobility", "Shoulder Mobility", "Ankle Mobility", "Wrist Mobility"] },
];
export const REGION_NAMES = MUSCLE_REGIONS.map((r) => r.region);
export const ALL_MUSCLES = MUSCLE_REGIONS.flatMap((r) => r.muscles);
const BY_NAME = new Map(MUSCLE_REGIONS.flatMap((r) => r.muscles.map((m) => [m.toLowerCase(), r.region] as const)));
/** a muscle typed by hand is placed by its words: "Upper Pec" is chest, "Rear Delt" is shoulders */
const WORDS: [RegExp, string][] = [
  [/chest|pec/i, "Chest"], [/trap|rhomb|lat|back|lumbar|erector|teres/i, "Back"], [/shoulder|delt|rotator|cuff/i, "Shoulders"],
  [/bicep|tricep|brachi|forearm|wrist|grip/i, "Arms"], [/\babs?\b|oblique|core|serratus|transverse|hip flex/i, "Core"],
  [/quad|ham|glute|adduct|abduct|calf|calves|gastro|soleus|tib|femor|vastus|leg/i, "Legs"], [/neck/i, "Neck"], [/mobility|stretch/i, "Mobility"],
];
export function regionOf(m: string): string {
  const hit = BY_NAME.get(m.trim().toLowerCase());
  if (hit) return hit;
  for (const [re, r] of WORDS) if (re.test(m)) return r;
  return "Other";
}

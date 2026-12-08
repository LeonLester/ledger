/** The sections of a coach's private note on a client. "log" is the dated journal and has many entries; every other section has one text. */
export const NOTE_SECTIONS = [
  { key: "injuries", label: "Injury history", hint: "Past and current injuries, surgeries, what happened and when." },
  { key: "weak", label: "Weak areas", hint: "Lagging muscles, weak points in lifts, movement faults." },
  { key: "pains", label: "Known pains", hint: "What hurts, where, in which movements, how bad." },
  { key: "rom", label: "Range of motion limits", hint: "Mobility restrictions, which joints, which positions." },
  { key: "habits", label: "Daily habits", hint: "Steps, nutrition, hydration, stress, anything outside the gym." },
  { key: "work", label: "Work style", hint: "Job, hours, desk or physical, travel, when they can train." },
  { key: "sleep", label: "Sleep", hint: "Hours, quality, schedule, what disturbs it." },
  { key: "other", label: "Other", hint: "Anything else worth remembering." },
] as const;
export type NoteSection = (typeof NOTE_SECTIONS)[number]["key"];
export const SECTION_KEYS: string[] = NOTE_SECTIONS.map((s) => s.key);
export const MAX_NOTE = 8000;
export interface ClientNote { id: string; section: string; body: string; created: number; updated: number }

/** Machines an exercise can be done on, with the brands that make them. Suggestions only: any name can be typed. */
export const MACHINES: Record<string, string[]> = {
  "Smith machine": ["Hammer Strength", "Life Fitness", "Technogym", "Matrix", "Cybex", "Precor", "Gym80", "Panatta", "Hoist", "Body-Solid", "Rogue", "Arsenal Strength", "Prime", "Nautilus"],
  "Leg press (45 degree)": ["Hammer Strength", "Life Fitness", "Technogym", "Matrix", "Cybex", "Precor", "Gym80", "Panatta", "Atlantis", "Arsenal Strength", "Prime", "Nautilus"],
  "Leg press (seated)": ["Life Fitness", "Technogym", "Matrix", "Cybex", "Precor", "Gym80", "Panatta", "Nautilus", "Hammer Strength"],
  "Hack squat": ["Hammer Strength", "Life Fitness", "Technogym", "Matrix", "Cybex", "Gym80", "Panatta", "Atlantis", "Arsenal Strength", "Rogue", "Prime"],
  "Pendulum squat": ["Hammer Strength", "Panatta", "Gym80", "Arsenal Strength", "Prime", "Rogue", "Atlantis"],
  "Cable stack": ["Life Fitness", "Technogym", "Matrix", "Cybex", "Precor", "Gym80", "Panatta", "Hoist", "Rogue", "Nautilus"],
  "Plate-loaded machine": ["Hammer Strength", "Life Fitness", "Panatta", "Gym80", "Atlantis", "Arsenal Strength", "Prime", "Rogue", "Nautilus"],
  "Pin-loaded machine": ["Life Fitness", "Technogym", "Matrix", "Cybex", "Precor", "Gym80", "Panatta", "Hoist", "Nautilus", "Body-Solid"],
  "Free weights": ["Eleiko", "Rogue", "Ivanko", "Texas Power Bar"],
  "Bodyweight": [],
  "Calf raise machine": ["Hammer Strength", "Life Fitness", "Technogym", "Matrix", "Cybex", "Gym80", "Panatta", "Atlantis", "Prime"],
  "Hip thrust machine": ["Hammer Strength", "Life Fitness", "Panatta", "Gym80", "Prime", "Arsenal Strength", "Rogue"],
  "Assisted machine": ["Life Fitness", "Technogym", "Matrix", "Cybex", "Precor", "Gym80", "Nautilus"],
};
export const MACHINE_NAMES = Object.keys(MACHINES);
/** ways to do the same lift that are not a machine: bar position, grip, stance, tempo */
export const STYLE_NAMES = ["High bar", "Low bar", "Safety bar", "Front rack", "Pause", "Tempo", "Close grip", "Wide grip", "Neutral grip", "Underhand", "Overhand", "Sumo", "Conventional", "Deficit", "Single leg", "Single arm"];
/** every brand above, for a machine that is not in the list */
export const ALL_BRANDS = [...new Set(Object.values(MACHINES).flat())].sort();
/** things people set up on a machine, offered as names for a setting */
export const SETUP_NAMES = ["Seat height", "Back pad", "Foot position", "Stance width", "Handle position", "Pin or stop", "Lever start angle", "Safety stops", "Pad height", "Bench angle", "Cable height", "Grip"];

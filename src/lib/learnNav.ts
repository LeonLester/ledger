import { create } from "zustand";
import { useStore } from "../store";

export type LearnView = "start" | "progression" | "terms" | "faq";

/** Lets any screen send you to a word: openLearn("terms", "rir") opens the Learn screen on that term. Kept apart from the screen so the screen itself loads only when opened. */
export const useLearnNav = create<{ view: LearnView | null; term: string | null }>(() => ({ view: null, term: null }));
export function openLearn(view: LearnView = "start", term?: string) {
  useLearnNav.setState({ view, term: term ?? null });
  useStore.getState().closeSession();
  window.dispatchEvent(new CustomEvent("ledger:tab", { detail: "learn" }));
}

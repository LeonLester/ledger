import { create } from "zustand";

/** Simple mode keeps clients to the four screens they need. Coaches and anyone who switches it on see every tool. */
const KEY = "ledger.adv";
const read = (): boolean | null => { try { const v = localStorage.getItem(KEY); return v == null ? null : v === "1"; } catch { return null; } };
export const useAdvanced = create<{ pref: boolean | null; set(v: boolean): void }>((set) => ({
  pref: read(),
  set: (v) => { try { localStorage.setItem(KEY, v ? "1" : "0"); } catch { /* blocked */ } set({ pref: v }); },
}));
/** True when the full toolset should show. An admin's setting on the account wins. Otherwise the device choice, then the role: coaches yes, clients no. */
export const useShowAdvanced = (user: { role: "athlete" | "coach"; tools?: boolean | null } | null | undefined) => {
  const pref = useAdvanced((s) => s.pref);
  return user?.tools ?? pref ?? user?.role === "coach";
};
/** Screens a client sees in simple mode. */
export const SIMPLE_TABS = new Set(["train", "plan", "progress", "learn", "more"]);

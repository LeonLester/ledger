import { api } from "../api";
import { useStore } from "../store";
import { syncNow, type Assignment } from "../sync";
import type { Generated } from "../data/templates";

const KEY = "ledger.startedAssignments";
const made = (): string[] => { try { return JSON.parse(localStorage.getItem(KEY) ?? "[]"); } catch { return []; } };
const remember = (id: string) => { try { localStorage.setItem(KEY, JSON.stringify([...made(), id].slice(-50))); } catch { /* storage blocked */ } };

/**
 * Makes a program from the coach the active one and tells the server it was started.
 * A program that was created but not yet confirmed is not created a second time when this runs again after a failure.
 */
export async function startAssignment(a: Assignment): Promise<void> {
  if (!made().includes(a.id)) {
    const p = a.payload as unknown as Omit<Generated, "meso"> & { meso: Generated["meso"] };
    const muscles = (a.payload as { library?: Record<string, string> }).library;
    await useStore.getState().createProgram((mid) => ({ ...p, meso: { ...p.meso, id: mid }, muscles }));
    remember(a.id);
  }
  await api("/api/assignments/accept", { id: a.id });
  await syncNow();
}

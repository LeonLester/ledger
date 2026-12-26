import { create } from "zustand";

/**
 * Live heart rate from a Bluetooth watch or strap that exposes the standard Heart Rate service (0x180D, measurement 0x2A37).
 * Chest straps do this out of the box. A watch has to be set to share or broadcast its heart rate: only then does it show up in the picker.
 * Nothing here has been run against a Nothing or CMF watch, so whether a given model offers the service is the first thing to confirm on the device.
 */
export const HR_SERVICE = "0000180d-0000-1000-8000-00805f9b34fb";
export const HR_MEASUREMENT = "00002a37-0000-1000-8000-00805f9b34fb";

export interface HrSample { bpm: number; /** the sensor reports skin contact: true, false, or null when it does not say */ contact: boolean | null; /** beat to beat intervals in ms, when sent */ rr: number[] }

/** Decodes one Heart Rate Measurement value (Bluetooth spec 0x2A37). Returns null for a frame too short to read. */
export function parseHeartRate(b: Uint8Array): HrSample | null {
  if (b.length < 2) return null;
  const f = b[0];
  const wide = (f & 0x01) !== 0;
  if (wide && b.length < 3) return null;
  const bpm = wide ? b[1] | (b[2] << 8) : b[1];
  const contactSupported = (f & 0x04) !== 0;
  const contact = contactSupported ? (f & 0x02) !== 0 : null;
  let i = wide ? 3 : 2;
  if (f & 0x08) i += 2; // energy expended
  const rr: number[] = [];
  if (f & 0x10) for (; i + 1 < b.length; i += 2) rr.push(Math.round(((b[i] | (b[i + 1] << 8)) / 1024) * 1000));
  return { bpm, contact, rr };
}

/** Average and peak over the samples, ignoring dropouts (0 bpm) and readings no person has. */
export function summarize(samples: number[]): { avg: number; max: number } | null {
  const ok = samples.filter((n) => n >= 30 && n <= 230);
  if (!ok.length) return null;
  return { avg: Math.round(ok.reduce((a, n) => a + n, 0) / ok.length), max: Math.max(...ok) };
}

export interface HrState {
  status: "off" | "connecting" | "live" | "error";
  bpm: number | null; name: string | null; error: string | null;
  /** every reading of the current connection, for the session average */
  samples: number[]; at: number | null;
}
export const useHr = create<HrState>(() => ({ status: "off", bpm: null, name: null, error: null, samples: [], at: null }));

let current: { id: string; stop: () => Promise<void> } | null = null;

/** Opens the device picker, connects and streams. Throws nothing: problems land in the store. */
export async function connectHr(): Promise<void> {
  const set = useHr.setState;
  set({ status: "connecting", error: null });
  try {
    const { BleClient } = await import("@capacitor-community/bluetooth-le");
    await BleClient.initialize({ androidNeverForLocation: true });
    const dev = await BleClient.requestDevice({ services: [HR_SERVICE] });
    const lost = () => { current = null; set({ status: "off", bpm: null }); };
    await BleClient.connect(dev.deviceId, lost);
    await BleClient.startNotifications(dev.deviceId, HR_SERVICE, HR_MEASUREMENT, (v) => {
      const s = parseHeartRate(new Uint8Array(v.buffer, v.byteOffset, v.byteLength));
      if (!s) return;
      set((p) => ({ status: "live", bpm: s.bpm > 0 && s.contact !== false ? s.bpm : null, at: Date.now(), samples: s.bpm > 0 && s.contact !== false ? [...p.samples.slice(-3600), s.bpm] : p.samples }));
    });
    current = { id: dev.deviceId, stop: async () => { try { await BleClient.stopNotifications(dev.deviceId, HR_SERVICE, HR_MEASUREMENT); await BleClient.disconnect(dev.deviceId); } catch { /* already gone */ } } };
    set({ status: "live", name: dev.name ?? "Heart rate sensor", samples: [] });
  } catch (e) {
    const m = e instanceof Error ? e.message : String(e);
    set({ status: /cancel|user/i.test(m) ? "off" : "error", error: /cancel|user/i.test(m) ? null : m });
  }
}

export async function disconnectHr(): Promise<void> {
  await current?.stop(); current = null;
  useHr.setState({ status: "off", bpm: null });
}

/** Clears the readings so the next session starts its own average. */
export const resetHr = () => useHr.setState({ samples: [] });

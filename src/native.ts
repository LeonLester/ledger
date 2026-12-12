import { Capacitor, registerPlugin, SystemBars, SystemBarsStyle } from "@capacitor/core";
import { App } from "@capacitor/app";
import { LocalNotifications } from "@capacitor/local-notifications";
import { phoneWeekday } from "./lib/reminders";
import type { LiveNotice } from "./lib/liveNotice";

/** Where the Android build is published by .github/workflows/android.yml */
const REPO = "LeonLester/ledger";
const REL = `https://api.github.com/repos/${REPO}/releases/tags/android-latest`;
export const APK_URL = `https://github.com/${REPO}/releases/download/android-latest/ledger.apk`;
export const HOME = "https://ledger.coachleonidas.com";

declare const __BUILD__: string;
export const BUILD: string = typeof __BUILD__ === "string" ? __BUILD__ : "dev";
export const isNative = Capacitor.isNativePlatform();
export const canUpdate = isNative && Capacitor.getPlatform() === "android";

const AppUpdate = registerPlugin<{ install(o: { url: string }): Promise<{ started?: boolean; needsPermission?: boolean }> }>("AppUpdate");

/** Android only: the session in the notification bar, and the ring when a rest ends. See SessionNoticePlugin.java. */
const SessionNotice = registerPlugin<{
  show(o: LiveNotice & { ring: boolean; tone: string }): Promise<void>;
  hide(): Promise<void>;
}>("SessionNotice");

export interface UpdateInfo { current: number; latest: number; available: boolean; url: string }

/** The release notes carry "Build N". A newer N than the installed build means an update. */
export async function checkUpdate(force = false): Promise<UpdateInfo | null> {
  if (!canUpdate) return null;
  try { if (!force && Date.now() - Number(localStorage.getItem("ledger.upd.at") || 0) < 6 * 3600e3) return null; } catch { /* storage blocked */ }
  const cur = Number((await App.getInfo()).build) || 0;
  const res = await fetch(REL, { headers: { accept: "application/vnd.github+json" } });
  if (!res.ok) throw new Error("release");
  const m = /Build (\d+)/.exec(((await res.json()) as { body?: string }).body ?? "");
  if (!m) throw new Error("notes");
  try { localStorage.setItem("ledger.upd.at", String(Date.now())); } catch { /* storage blocked */ }
  const latest = Number(m[1]);
  return { current: cur, latest, available: latest > cur, url: APK_URL };
}

/** Downloads the APK inside the app and opens the system installer. */
export function installUpdate(url: string) { return AppUpdate.install({ url }); }
/** Last resort when the in-app download fails: the system browser downloads the APK and offers to install it. */
/** Opens a web page: in the system browser inside the Android app, in a new tab on the web. */
export async function openUrl(url: string) {
  if (isNative) { const { Browser } = await import("@capacitor/browser"); await Browser.open({ url }); } else window.open(url, "_blank", "noopener");
}
export async function openApkInBrowser(url = APK_URL) { const { Browser } = await import("@capacitor/browser"); await Browser.open({ url }); }

/** Web: ask the service worker for a newer build. It installs and reloads by itself when one exists. */
export async function checkWebUpdate(): Promise<"checked" | "unsupported"> {
  if (!("serviceWorker" in navigator)) return "unsupported";
  const r = await navigator.serviceWorker.getRegistration();
  if (!r) return "unsupported";
  await r.update();
  return "checked";
}

/** Keeps the status and navigation bar icons readable against the app theme. */
export function syncSystemBars(theme: "auto" | "dark" | "light") {
  if (!isNative) return;
  const dark = theme === "dark" || (theme === "auto" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  void SystemBars.setStyle({ style: dark ? SystemBarsStyle.Dark : SystemBarsStyle.Light }).catch(() => {});
}


/* Rest timer alarm and the session in the notification bar. The WebView stops running timers when the app is in the background, so on Android the phone is rung by a system alarm (SessionNotice) and the bar keeps its own clock. The browser shows the same through the service worker. */
let notifOk = false;
let ctx: AudioContext | null = null;

/** Call from a tap: unlocks audio for the beep and asks once for notification permission. */
export async function primeAlarm() {
  try { ctx = ctx ?? new AudioContext(); if (ctx.state === "suspended") await ctx.resume(); } catch { /* no audio */ }
  if (!isNative) {
    try { if ((restNotify || liveNotify) && typeof Notification !== "undefined" && Notification.permission === "default") await Notification.requestPermission(); } catch { /* unsupported */ }
    return;
  }
  try {
    const p = await LocalNotifications.checkPermissions();
    const r = p.display === "granted" ? p : await LocalNotifications.requestPermissions();
    notifOk = r.display === "granted";
  } catch { /* permission or plugin missing */ }
}

let restNotify = true;
let liveNotify = true;
let webTimer: ReturnType<typeof setTimeout> | undefined;
export const setRestNotify = (on: boolean) => { restNotify = on; if (!on) void cancelRest(); };
export const setLiveNotify = (on: boolean) => { liveNotify = on; };

/** Browser: the notifications go through the service worker when there is one, because only it can show them with the page closed or in the background. */
async function webNotify(title: string, o: NotificationOptions & { renotify?: boolean; timestamp?: number; vibrate?: number[] }) {
  const reg = await navigator.serviceWorker?.getRegistration();
  if (reg) await reg.showNotification(title, o); else new Notification(title, o);
}
const webAllowed = () => typeof Notification !== "undefined" && Notification.permission === "granted";
const closeWeb = async (tag: string) => {
  try { const reg = await navigator.serviceWorker?.getRegistration(); (await reg?.getNotifications({ tag }))?.forEach((n) => n.close()); } catch { /* none open */ }
};

/** What the browser notification says when the rest ends: the next set, from the last session update. */
let webNext = "Next set";

/** Browser: a notification when the rest ends. Only shown while the page is hidden, because the page rings by itself when you are looking at it. */
async function showWebRest() {
  if (document.visibilityState === "visible") return;
  try {
    await webNotify("Rest over", { body: webNext, tag: "rest", icon: "/icon-192.png", badge: "/icon-192.png", renotify: true, requireInteraction: false, vibrate: [400, 150, 400, 150, 400] });
    if (lastLive) void showWebLive({ ...lastLive, restUntil: 0 });
  } catch { /* notifications blocked */ }
}

export async function scheduleRest(at: number) {
  if (!restNotify || isNative) return; // on Android the alarm is set together with the session notification
  clearTimeout(webTimer);
  if (webAllowed()) webTimer = setTimeout(() => void showWebRest(), Math.max(0, at - Date.now()));
}

export async function cancelRest() {
  clearTimeout(webTimer); stopRing();
}

let lastLive: LiveNotice | null = null;
const hhmm = (t: number) => new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

/** Browser: the session while the page is hidden. A web notification cannot count down by itself, so a rest shows the time it ends. */
async function showWebLive(n: LiveNotice) {
  if (!webAllowed() || !liveNotify) return;
  try {
    const resting = n.restUntil > Date.now();
    const body = resting ? `Rest until ${hhmm(n.restUntil)}. ${n.next}` : n.text;
    await webNotify(resting ? "Rest" : n.title, { body: n.detail ? `${body}\n${n.detail}` : body, tag: "session", icon: "/icon-192.png", badge: "/icon-192.png", silent: true, requireInteraction: true, timestamp: n.start });
  } catch { /* notifications blocked */ }
}

/** Puts the running session in the notification bar, or takes it out when `n` is null. On Android it stays while the app is in the background; in a browser it shows only while the page is hidden. */
export async function showLive(n: LiveNotice | null) {
  lastLive = n;
  if (n) webNext = n.next;
  if (isNative) {
    try { if (n && liveNotify) await SessionNotice.show({ ...n, ring: restNotify, tone: restTone }); else await SessionNotice.hide(); } catch { /* plugin missing */ }
    return;
  }
  if (!n || !liveNotify || document.visibilityState === "visible") { await closeWeb("session"); return; }
  await showWebLive(n);
}

/** One short tone, for the timer cues. */
export function beep(freq = 880, ms = 140, vol = 0.35) {
  try {
    const a = ctx ?? new AudioContext(); ctx = a; if (a.state === "suspended") void a.resume();
    const t0 = a.currentTime, o = a.createOscillator(), g = a.createGain();
    o.type = "sine"; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + ms / 1000);
    o.connect(g); g.connect(a.destination); o.start(t0); o.stop(t0 + ms / 1000 + 0.02);
  } catch { /* audio blocked */ }
}
export function buzz(pattern: number | number[]) { try { navigator.vibrate?.(pattern); } catch { /* unsupported */ } }

export type RestTone = "ringtone" | "notification" | "alarm";
export const REST_TONES: { v: RestTone; label: string }[] = [
  { v: "ringtone", label: isNative ? "Phone ringtone" : "Classic beeps" },
  { v: "notification", label: isNative ? "Notification chime" : "Soft chime" },
  { v: "alarm", label: isNative ? "Alarm" : "Alarm" },
];
/** The ring never lasts longer than this, however long the tone is. */
export const RING_MAX_MS = 10_000;
let restTone: RestTone = "ringtone";
export const setRestTone = (t: RestTone | undefined) => { restTone = t ?? "ringtone"; };

let ringTimer: ReturnType<typeof setInterval> | undefined;
let ringStop: ReturnType<typeof setTimeout> | undefined;
/** Stops a ring that is still playing. */
export function stopRing() {
  clearInterval(ringTimer); clearTimeout(ringStop); ringTimer = ringStop = undefined;
  try { navigator.vibrate?.(0); } catch { /* unsupported */ }
}

/** One cycle of a tone, and how often it repeats. */
function playCycle(a: AudioContext, tone: RestTone) {
  const t0 = a.currentTime;
  const note = (type: OscillatorType, f: number, at: number, len: number, vol: number) => {
    const o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t0 + at); g.gain.exponentialRampToValueAtTime(vol, t0 + at + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + len);
    o.connect(g); g.connect(a.destination); o.start(t0 + at); o.stop(t0 + at + len + 0.02);
  };
  if (tone === "alarm") { for (let k = 0; k < 4; k++) note("square", k % 2 ? 1320 : 990, k * 0.14, 0.12, 0.4); return 900; }
  if (tone === "notification") { note("sine", 880, 0, 0.5, 0.45); note("sine", 1318, 0.18, 0.7, 0.4); return 1600; }
  for (let k = 0; k < 3; k++) note("square", k === 2 ? 1175 : 880, k * 0.32, 0.25, 0.5);
  return 1300;
}

/** Rings in the page: the chosen tone, repeated, for at most ten seconds. `force` plays it even when the system notification would ring. */
export function ringNow(opts: { tone?: RestTone; force?: boolean; once?: boolean } = {}) {
  if (!opts.force && notifOk && restNotify) return; // the system notification rings instead
  stopRing();
  const tone = opts.tone ?? restTone;
  try { if (!opts.once) navigator.vibrate?.([400, 150, 400, 150, 400, 150, 400]); } catch { /* unsupported */ }
  try {
    const a = ctx ?? new AudioContext(); ctx = a; if (a.state === "suspended") void a.resume();
    const every = playCycle(a, tone);
    if (opts.once) return;
    ringTimer = setInterval(() => { try { playCycle(a, tone); } catch { /* audio blocked */ } }, every);
    ringStop = setTimeout(stopRing, RING_MAX_MS);
  } catch { /* audio blocked */ }
}

const REM_BASE = 8000;
/** Repeating phone notifications for the coach's scheduled reminders, one per reminder and day. Replaces the ones set before; does nothing on the web, where the Train screen and the calendar link carry them. */
export async function scheduleReminders(list: { id: string; title: string; body: string | null; days: number[]; time: string }[]) {
  if (!isNative) return;
  try {
    const sig = JSON.stringify(list.filter((r) => r.days.length).map((r) => [r.id, r.title, r.body, r.days, r.time]));
    if (localStorage.getItem("ledger.remSig") === sig) return;
    const have = await LocalNotifications.checkPermissions();
    const perm = list.some((r) => r.days.length) ? (have.display === "granted" ? have : await LocalNotifications.requestPermissions()) : have;
    const old = (await LocalNotifications.getPending()).notifications.filter((n) => n.id >= REM_BASE && n.id < REM_BASE + 1000);
    if (old.length) await LocalNotifications.cancel({ notifications: old.map((n) => ({ id: n.id })) });
    if (perm.display === "granted") {
      await LocalNotifications.createChannel({ id: "reminders", name: "Reminders", description: "Check-ins and form videos from your coach", importance: 4, visibility: 1, vibration: true });
      let id = REM_BASE;
      const out: Parameters<typeof LocalNotifications.schedule>[0]["notifications"] = [];
      for (const r of list) {
        const [hour, minute] = r.time.split(":").map(Number);
        for (const d of r.days) if (id < REM_BASE + 1000) out.push({ id: id++, title: r.title, body: (r.body ?? "Open Ledger").slice(0, 200), channelId: "reminders", schedule: { on: { weekday: phoneWeekday(d), hour, minute }, allowWhileIdle: true }, autoCancel: true });
      }
      if (out.length) await LocalNotifications.schedule({ notifications: out });
    }
    localStorage.setItem("ledger.remSig", sig);
  } catch { /* notifications blocked */ }
}

let noticeId = 2000;
/** A phone notification right now, for something the coach did while the app was in the background. Needs notification permission, which the rest timer already asks for. */
export async function notifyNow(title: string, body: string) {
  try {
    if (!isNative) {
      if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
      const reg = await navigator.serviceWorker?.getRegistration();
      const o = { body, tag: "coach", icon: "/icon-192.png" };
      if (reg) await reg.showNotification(title, o); else new Notification(title, o);
      return;
    }
    const p = await LocalNotifications.checkPermissions();
    if (p.display !== "granted") return;
    await LocalNotifications.createChannel({ id: "coach", name: "Coach", description: "Programs and changes from your coach", importance: 4, visibility: 1, vibration: true });
    await LocalNotifications.schedule({ notifications: [{ id: noticeId++, title, body: body.slice(0, 200), channelId: "coach", schedule: { at: new Date(Date.now() + 500) }, autoCancel: true }] });
  } catch { /* notifications blocked */ }
}

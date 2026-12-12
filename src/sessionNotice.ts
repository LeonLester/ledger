import { useStore } from "./store";
import { setLiveNotify, setRestNotify, setRestTone, showLive } from "./native";
import { liveNotice, liveSession, noticeKey } from "./lib/liveNotice";

/**
 * Keeps the notification bar in step with the running session: its name, the exercise and set, the rest time left, and the ring when the
 * rest ends. Returns the function that stops it. Runs once, from the app shell.
 */
export function startLiveNotice(): () => void {
  let sent: string | undefined; // undefined until the first pass, so a notification left behind by a closed app is removed
  const run = () => {
    const s = useStore.getState();
    setRestNotify(s.settings.restNotify !== false);
    setLiveNotify(s.settings.liveNotify !== false);
    setRestTone(s.settings.restTone);
    const now = Date.now();
    const n = liveNotice(liveSession(s.sessions, s.openSession, now), s.rest, now);
    const key = `${noticeKey(n)}|${s.settings.restNotify !== false}|${s.settings.liveNotify !== false}|${s.settings.restTone ?? ""}`;
    if (key === sent) return;
    sent = key;
    void showLive(n);
  };
  run();
  const off = useStore.subscribe(run);
  // a browser shows the notification only while the page is hidden
  const vis = () => { sent = undefined; run(); };
  document.addEventListener("visibilitychange", vis);
  return () => { off(); document.removeEventListener("visibilitychange", vis); };
}

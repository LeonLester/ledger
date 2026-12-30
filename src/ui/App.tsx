import { Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import { Bell, BookOpen, CalendarRange, Dumbbell, LogOut, Library as LibraryIcon, PanelLeftClose, PanelLeftOpen, Settings2, TrendingUp, Users, X } from "lucide-react";
import { useStore } from "../store";
import { Train } from "./Train";
import { Plan } from "./Plan";
import { More } from "./More";
import { Welcome } from "./Programs";
import { canUpdate, checkUpdate, isNative, RING_MAX_MS, ringNow, scheduleRest, syncSystemBars } from "../native";
import { startLiveNotice } from "../sessionNotice";
import { Auth } from "./Auth";
import { Component, type ReactNode } from "react";
import { startAssignment } from "../lib/assign";
import { scheduleReminders } from "../native";
import { dismissNotice, logout, markSeen, noticesOf, resume, setAfterPull, unreadCount, useSync, watchGoogleReturn } from "../sync";
import { ConsentGate, SyncChip, VerifyBanner, needsConsent, useVerifyLink } from "./Account";
import { SIMPLE_TABS, useShowAdvanced } from "../lib/mode";
import { syncMealcost } from "../mealcost";
import { tl, type L } from "../i18n";

/** Screens that are not the first thing you see load on demand, so the log opens sooner on a slow phone. */
const Progress = lazy(() => import("./Progress").then((m) => ({ default: m.Progress })));
const Coach = lazy(() => import("./Coach").then((m) => ({ default: m.Coach })));
const LibraryHub = lazy(() => import("./Tools").then((m) => ({ default: m.LibraryHub })));
const Learn = lazy(() => import("./Learn").then((m) => ({ default: m.Learn })));
const Admin = lazy(() => import("./Admin").then((m) => ({ default: m.Admin })));
const Landing = lazy(() => import("./Landing").then((m) => ({ default: m.Landing })));

const TABS = [
  { id: "train", label: "Train", Icon: Dumbbell }, { id: "plan", label: "Plan", Icon: CalendarRange },
  { id: "progress", label: "Progress", Icon: TrendingUp }, { id: "learn", label: "Learn", Icon: BookOpen }, { id: "library", label: "Library", Icon: LibraryIcon }, { id: "coach", label: "Clients", Icon: Users }, { id: "more", label: "More", Icon: Settings2 },
] as readonly { id: string; label: string; Icon: typeof Dumbbell }[];
type TabId = "train" | "plan" | "progress" | "learn" | "library" | "coach" | "more";

const initials = (n: string) => n.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("") || "?";

function RestBar() {
  const { rest, stopRest, startRest } = useStore();
  const [now, setNow] = useState(Date.now());
  useEffect(() => { if (!rest) return; const t = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(t); }, [rest]);
  const left = rest ? Math.max(0, Math.ceil((rest.until - now) / 1000)) : 0;
  useEffect(() => {
    if (rest && left === 0) {
      ringNow();
      const t = setTimeout(stopRest, RING_MAX_MS); return () => clearTimeout(t);
    }
  }, [left, rest, stopRest]);
  if (!rest) return null;
  const adj = (d: number) => { const until = rest.until + d * 1000; useStore.setState({ rest: { ...rest, until, total: rest.total + d } }); void scheduleRest(until); };
  return (
    <div className={`restbar ${left === 0 ? "go" : left <= 15 ? "low" : ""}`} role="timer" aria-label="Rest timer">
      <div><div className="xs" style={{ opacity: .7 }}>{left === 0 ? "Go" : left <= 15 ? "Almost" : "Rest"}</div><div className="t">{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</div></div>
      <button className="btn sm" onClick={() => adj(-15)} aria-label="Subtract 15 seconds">-15</button>
      <button className="btn sm" onClick={() => adj(15)} aria-label="Add 15 seconds">+15</button>
      <button className="btn sm" onClick={stopRest}>Skip</button>
      <div className="bar" style={{ width: `${Math.min(100, (left / rest.total) * 100)}%` }} />
    </div>
  );
  void startRest;
}

/** Shows what went wrong instead of a blank screen. */
class Boundary extends Component<{ children: ReactNode; reset: unknown }, { err: Error | null; at: unknown }> {
  state = { err: null as Error | null, at: this.props.reset };
  static getDerivedStateFromError(err: Error) { return { err }; }
  /** A screen's code file can be gone or half cached right after a new version goes live. Reloading fetches the new version; once per half minute, so a real fault cannot loop. */
  componentDidCatch(err: Error) {
    if (!/dynamically imported module|importing a module script failed|failed to fetch dynamically/i.test(err.message)) return;
    try {
      const last = Number(sessionStorage.getItem("ledger.chunkReload") ?? 0);
      if (Date.now() - last < 30_000) return;
      sessionStorage.setItem("ledger.chunkReload", String(Date.now()));
    } catch { /* storage blocked: the Reload button is still there */ return; }
    location.reload();
  }
  static getDerivedStateFromProps(p: { reset: unknown }, s: { at: unknown }) { return p.reset !== s.at ? { err: null, at: p.reset } : null; }
  render() {
    if (!this.state.err) return this.props.children;
    return <div className="stack"><h2>Something went wrong on this screen</h2><p className="dim small">{this.state.err.message}</p>
      <div className="row"><button className="btn" onClick={() => this.setState({ err: null })}>Try again</button><button className="btn" onClick={() => location.reload()}>Reload the app</button></div></div>;
  }
}


/** What the coach did, shown on every screen until you follow it: a program waiting to be started, or a change to your plan. The button takes you to it. */
function CoachNotices({ tab, go }: { tab: string; go: (t: TabId) => void }) {
  const assignments = useSync((s) => s.assignments), comments = useSync((s) => s.comments), dismissed = useSync((s) => s.dismissed);
  const list = useMemo(() => noticesOf({ assignments, comments, dismissed }).filter((n) => n.go !== tab), [assignments, comments, dismissed, tab]);
  if (!list.length) return null;
  return (
    <div className="stack" style={{ gap: 8, marginBottom: 16 }} role="region" aria-label="From your coach">
      {list.slice(0, 2).map((n) => (
        <div key={n.id} className="panel item" style={{ padding: 12, gap: 8, borderColor: "var(--accent)" }} role="status">
          <div className="row" style={{ gap: 8, flexWrap: "nowrap", minWidth: 0, flex: "1 1 220px" }}><Bell size={18} color="var(--accent)" style={{ flex: "none" }} /><div style={{ minWidth: 0 }}><b>{n.title}</b><div className="dim small" style={{ overflowWrap: "anywhere" }}>{n.text}</div></div></div>
          <div className="row" style={{ gap: 4 }}>
            <button className="btn sm primary" onClick={() => { go(n.go); if (n.kind === "program") dismissNotice(n.id); setTimeout(() => document.getElementById("coach-inbox")?.scrollIntoView({ block: "start", behavior: "smooth" }), 80); }}>{n.kind === "assign" ? "Review and start" : "See changes"}</button>
            <button className="btn ghost icon sm" aria-label="Dismiss" onClick={() => dismissNotice(n.id)}><X size={16} /></button>
          </div>
        </div>
      ))}
      {list.length > 2 && <p className="faint xs">And {list.length - 2} more from your coach.</p>}
    </div>
  );
}

const PROMPT: Record<"title" | "text" | "open", L> = {
  title: ["New here? Read the quick guide", "Νέος εδώ; Διάβασε τον σύντομο οδηγό"],
  text: ["Five minutes on RIR, how weight goes up and what the words in the app mean.", "Πέντε λεπτά για το RIR, πώς ανεβαίνει το βάρος και τι σημαίνουν οι λέξεις στην εφαρμογή."],
  open: ["Open the guide", "Άνοιξε τον οδηγό"],
};

/** A new client is sent to the guide once: it stays until they open it or put it off. */
function LearnPrompt({ go }: { go: () => void }) {
  const setSettings = useStore((s) => s.setSettings);
  return (
    <div className="panel item" style={{ padding: 12, gap: 8, marginBottom: 16, borderColor: "var(--accent)" }} role="region" aria-label={tl(PROMPT.title)}>
      <div className="row" style={{ gap: 8, flexWrap: "nowrap", minWidth: 0, flex: "1 1 220px" }}><BookOpen size={18} color="var(--accent)" style={{ flex: "none" }} /><div style={{ minWidth: 0 }}><b>{tl(PROMPT.title)}</b><div className="dim small">{tl(PROMPT.text)}</div></div></div>
      <div className="row" style={{ gap: 4 }}>
        <button className="btn sm primary" onClick={go}>{tl(PROMPT.open)}</button>
        <button className="btn ghost icon sm" aria-label="Dismiss" onClick={() => setSettings({ learn: "later" })}><X size={16} /></button>
      </div>
    </div>
  );
}

export function App() {
  const { ready, settings, toast, openSession, mesos } = useStore();
  /** a reload keeps the browser's history entry, so the screen you were on comes back */
  const restored = useRef<TabId | "admin" | null>(null);
  const [tab, setTab] = useState<TabId | "admin">(() => { try { const t = (history.state as { ledger?: number; tab?: TabId | "admin" } | null); if (t?.ledger && t.tab) { restored.current = t.tab; return t.tab; } } catch { /* ignore */ } return "train"; });
  /** signed-out visitors see the landing page first, unless they came from an invite or coach link, a login link, or the Android app */
  const landingOk = useMemo(() => {
    if (isNative) return false;
    try { return !/invite=|coach=|reset=|verify=|#login|#signup/.test(location.hash) && !sessionStorage.getItem("ledger.invite") && !sessionStorage.getItem("ledger.coach"); } catch { return true; }
  }, []);
  const [entry, setEntry] = useState<"login" | "signup" | null>(() => (landingOk ? null : /#signup|invite=|coach=/.test(location.hash) ? "signup" : "login"));
  useEffect(() => { const h = (e: Event) => setTab((e as CustomEvent<"admin">).detail); window.addEventListener("ledger:tab", h); return () => window.removeEventListener("ledger:tab", h); }, []);
  const { phase, user } = useSync();
  const adv = useShowAdvanced(user);
  const unread = useSync(unreadCount);
  const assignmentsNow = useSync((s) => s.assignments), commentsNow = useSync((s) => s.comments), dismissedNow = useSync((s) => s.dismissed);
  const notices = useMemo(() => noticesOf({ assignments: assignmentsNow, comments: commentsNow, dismissed: dismissedNow }), [assignmentsNow, commentsNow, dismissedNow]);
  const dots: Record<string, number> = { train: unread + notices.filter((n) => n.go === "train").length, plan: notices.filter((n) => n.go === "plan").length };
  useEffect(() => { const h = (e: Event) => useStore.getState().say(String((e as CustomEvent).detail)); window.addEventListener("ledger:notice", h); return () => window.removeEventListener("ledger:notice", h); }, []);
  /** opening the plan is following a plan change */
  useEffect(() => { if (tab === "plan" && !openSession) { const ids = notices.filter((n) => n.go === "plan").map((n) => n.id); if (ids.length) dismissNotice(...ids); } }, [tab, openSession, notices]);
  useVerifyLink();
  useEffect(() => startLiveNotice(), []);
  const remindersNow = useSync((s) => s.reminders);
  useEffect(() => { if (phase === "in") void scheduleReminders(remindersNow); }, [phase, remindersNow]);
  /** A program the coach started for you becomes the active one by itself, unless a session is being logged right now: then it waits until that one is finished. */
  const logging = useStore((s) => s.sessions.some((x) => x.status === "active" && !!x.started && Date.now() - x.started < 6 * 36e5));
  const tried = useRef(new Map<string, number>());
  useEffect(() => {
    if (phase !== "in" || !ready || logging) return;
    const a = assignmentsNow.find((x) => x.state === "sent" && x.auto);
    if (!a || Date.now() - (tried.current.get(a.id) ?? 0) < 60_000) return;
    tried.current.set(a.id, Date.now());
    startAssignment(a).then(() => useStore.getState().say(`${a.coach} started ${a.name} for you`)).catch((e) => useStore.getState().say((e as Error).message));
  }, [phase, ready, logging, assignmentsNow]);
  useEffect(() => { if (tab === "train" && !openSession) markSeen(); }, [tab, openSession, unread]);
  const avatar = useStore((s) => s.avatar);
  const [collapsed, setCollapsed] = useState(() => { try { return localStorage.getItem("ledger.nav") === "1"; } catch { return false; } });
  useEffect(() => { try { localStorage.setItem("ledger.nav", collapsed ? "1" : "0"); } catch { /* storage blocked */ } }, [collapsed]);
  /** a coach with no program of their own starts on Clients, once, and never pulls you back after you moved */
  const coachStart = useRef(false);
  useEffect(() => {
    if (coachStart.current || user?.role !== "coach" || !ready) return;
    coachStart.current = true;
    if (!settings.onboarded && !restored.current) setTab((t) => (t === "train" ? "coach" : t));
  }, [user?.role, settings.onboarded, ready]);
  useEffect(() => {
    setAfterPull(async () => { if (useSync.getState().user) await useStore.getState().init(); else useStore.getState().clear(); });
    if (!watchGoogleReturn((m) => useStore.getState().say(m))) void resume();
  }, []);
  useEffect(() => { if (ready) void syncMealcost(); }, [ready]);
  /** The browser's back button (and a mouse's back button) walks through screens inside the app instead of leaving it. */
  const signedIn = phase === "in" || (!!user && ready);
  const fromPop = useRef(false);
  const seen = useRef<string | null>(null);
  useEffect(() => {
    if (!signedIn) { seen.current = null; return; }
    const here = `${tab}|${openSession ?? ""}`;
    if (seen.current === null) { // first screen: a base entry to fall back to, then the screen itself. After a reload the entries are already there.
      try {
        if ((history.state as { ledger?: number } | null)?.ledger) history.replaceState({ ledger: 1, tab, sess: openSession }, "");
        else { history.replaceState({ ledgerBase: 1 }, ""); history.pushState({ ledger: 1, tab, sess: openSession }, ""); }
      } catch { /* history blocked */ }
    } else if (seen.current !== here && !fromPop.current) {
      try { history.pushState({ ledger: 1, tab, sess: openSession }, ""); } catch { /* history blocked */ }
    }
    fromPop.current = false; seen.current = here;
  }, [signedIn, tab, openSession]);
  useEffect(() => {
    if (!signedIn) return;
    const on = (e: PopStateEvent) => {
      const st = e.state as { ledger?: number; ledgerBase?: number; tab?: TabId | "admin"; sess?: string | null } | null;
      if (st?.ledger) { fromPop.current = seen.current !== `${st.tab ?? "train"}|${st.sess ?? ""}`; setTab(st.tab ?? "train"); useStore.setState({ openSession: st.sess ?? null }); }
      else if (st?.ledgerBase) { try { history.forward(); } catch { /* ignore */ } } // already at the first screen: stay in the app
    };
    window.addEventListener("popstate", on); return () => window.removeEventListener("popstate", on);
  }, [signedIn]);
  useEffect(() => { if (canUpdate) checkUpdate().then((u) => u && useStore.setState({ update: u })).catch(() => {}); }, []);
  useEffect(() => {
    const r = document.documentElement;
    if (settings.theme === "auto") r.removeAttribute("data-theme"); else r.setAttribute("data-theme", settings.theme);
    syncSystemBars(settings.theme);
    const mq = window.matchMedia("(prefers-color-scheme: dark)"); const on = () => syncSystemBars(settings.theme); mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [settings.theme]);
  useEffect(() => {
    const r = document.documentElement;
    if (!settings.textSize || settings.textSize === "m") r.removeAttribute("data-text"); else r.setAttribute("data-text", settings.textSize);
  }, [settings.textSize]);
  if (phase === "out") return <>{entry ? <Auth initialMode={entry} onBack={landingOk ? () => setEntry(null) : undefined} /> : <Suspense fallback={null}><Landing go={setEntry} /></Suspense>}{toast && <div className="toast" role="status">{toast}</div>}</>;
  if (phase === "booting" || !ready) return <div className="main"><h1>Ledger</h1><p className="sub">Loading your log</p></div>;
  if (needsConsent(user)) return <ConsentGate />;
  const noProgram = !settings.onboarded || mesos.length === 0;
  if (noProgram && user?.role !== "coach") return <Welcome />;
  return (
    <div className={`app ${collapsed ? "collapsed" : ""}`}>
      <nav className="nav" aria-label="Main">
        <div className="nav-head">
          <div className="brand"><span className="brand-full">Ledger</span>{collapsed && "L"}</div>
          <button className="nav-toggle" aria-label={collapsed ? "Expand the sidebar" : "Collapse the sidebar"} aria-expanded={!collapsed} onClick={() => setCollapsed(!collapsed)}>{collapsed ? <PanelLeftOpen size={20} /> : <PanelLeftClose size={20} />}</button>
        </div>
        {TABS.filter((t) => (t.id !== "coach" || user?.role === "coach") && (adv || SIMPLE_TABS.has(t.id) || t.id === "coach") && (t.id !== "learn" && t.id !== "library" || !!settings.navTabs?.includes(t.id))).map(({ id, label, Icon }) => (
          <button key={id} aria-current={tab === id || (id === "more" && (tab === "learn" || tab === "library") && !settings.navTabs?.includes(tab)) ? "page" : undefined} title={collapsed ? label : undefined} onClick={() => { setTab(id as TabId); if (id !== "train") useStore.getState().closeSession(); }}><span className="ico"><Icon size={22} strokeWidth={2.2} />{dots[id] > 0 && <i className="dot" aria-label={`${dots[id]} new from your coach`} />}</span><span className="nav-label">{label}</span></button>
        ))}
        {user && (
          <div className="nav-extra nav-account">
            <button className="who" aria-label={`Account: ${user.name}`} title={collapsed ? `${user.name}, ${user.email}` : undefined} onClick={() => { setTab("more"); useStore.getState().closeSession(); }}>
              {avatar ? <img className="avatar" src={avatar} alt="" /> : <span className="avatar" aria-hidden="true">{initials(user.name || user.email)}</span>}
              <span className="who-text"><b>{user.name}</b><span>{user.email}</span></span>
            </button>
            <button className="nav-out" aria-label="Log out" title="Log out" onClick={() => confirm("Log out of this device?") && void logout()}><LogOut size={18} /></button>
          </div>
        )}
      </nav>
      <main className="main" id="main" data-open={openSession ? "1" : undefined}>
        {!openSession && <><VerifyBanner /><CoachNotices tab={tab} go={(t) => { setTab(t); useStore.getState().closeSession(); }} />{user && user.role !== "coach" && !settings.learn && tab !== "learn" && !noProgram && <LearnPrompt go={() => setTab("learn")} />}<SyncChip /></>}
        <Boundary reset={tab}><Suspense fallback={<p className="dim small" role="status">Loading</p>}>{noProgram && ["train", "plan", "progress"].includes(tab) ? <Welcome /> : <>
          {tab === "train" && <Train />}{tab === "plan" && <Plan />}{tab === "progress" && <Progress />}{tab === "learn" && <Learn />}{tab === "library" && <LibraryHub />}{tab === "coach" && <Coach />}{tab === "more" && <More />}{tab === "admin" && user?.admin && <Admin onBack={() => setTab("more")} />}</>}</Suspense></Boundary>
      </main>
      <RestBar />
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}

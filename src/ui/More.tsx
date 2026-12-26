import { HeartRateSettings } from "./HeartRate";
import { useEffect, useRef, useState } from "react";
import { Download, Plus, Trash2, Upload } from "lucide-react";
import { DEFAULT_RIR_TYPES } from "../lib/rir";
import { getLang, setLang } from "../i18n";
import { useStore } from "../store";
import { sessionDate, sortSessions } from "../lib/selectors";
import { DecBox, Fold, IntBox, MODE_NAMES, ModeMenu, Seg, useView } from "./common";
import { SamplePicker } from "./Samples";
import { FitNotesImport } from "./FitNotesImport";
import { DEFAULT_WARM, E1RM_LABEL, E1RM_TEXT, SCORE_LABEL, checkFormula, est1rm, parseWarm, warmText, compile, type E1rmKey, type ScoreKey } from "../lib/formulas";
import { working } from "../lib/math";
import { api } from "../api";
import { LINK_PAGE, connectMealcost, disconnectMealcost, syncMealcost, useMealcost } from "../mealcost";
import { joinCoach, logout, syncNow, useSync } from "../sync";
import { Devices, IntakeForm, NotifyToggle } from "./Account";
import { ShareMine, SharedWithMe } from "./Shared";
import { useAdvanced, useShowAdvanced } from "../lib/mode";
import { APK_URL, BUILD, canUpdate, checkUpdate, checkWebUpdate, installUpdate, isNative, openApkInBrowser, primeAlarm, REST_TONES, ringNow, type RestTone } from "../native";

function save(name: string, text: string, type = "text/plain") {
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
const csv = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;

function RirTypes() {
  const { settings, setSettings } = useStore();
  const rpe = settings.effort === "rpe";
  const types = settings.rirTypes ?? DEFAULT_RIR_TYPES;
  const put = (t: typeof types) => setSettings({ rirTypes: t });
  const upd = (i: number, p: Partial<(typeof types)[number]>) => put(types.map((t, k) => (k === i ? { ...t, ...p } : t)));
  return (
    <section className="stack" aria-label="RIR types">
      <div><p className="dim small">Give each kind of exercise its own effort target across a block. In Plan you choose a type per exercise and per training day, and its {rpe ? "RPE" : "RIR"} moves from the first week to the last build week. A deload week sits above the start.</p></div>
      <div className="stack" style={{ gap: 8 }}>
        <div className="row xs faint" style={{ flexWrap: "nowrap", gap: 8 }}><span style={{ flex: 1 }}>Name</span><span style={{ width: 64, textAlign: "center" }}>First week</span><span style={{ width: 64, textAlign: "center" }}>Last week</span><span style={{ width: 36 }} /></div>
        {types.map((t, i) => (
          <div key={t.id} className="row" style={{ flexWrap: "nowrap", gap: 8 }}>
            <input className="input" aria-label={`Name of type ${i + 1}`} value={t.name} onChange={(e) => upd(i, { name: e.target.value })} />
            <IntBox label={`${t.name} first week ${rpe ? "RPE" : "RIR"}`} style={{ width: 64, flex: "none", textAlign: "center" }} min={0} max={rpe ? 10 : 20} value={rpe ? 10 - t.start : t.start} onCommit={(n) => n != null && upd(i, { start: rpe ? 10 - n : n })} />
            <IntBox label={`${t.name} last week ${rpe ? "RPE" : "RIR"}`} style={{ width: 64, flex: "none", textAlign: "center" }} min={0} max={rpe ? 10 : 20} value={rpe ? 10 - t.end : t.end} onCommit={(n) => n != null && upd(i, { end: rpe ? 10 - n : n })} />
            <button className="btn ghost icon sm act-remove" aria-label={`Remove ${t.name}`} onClick={() => put(types.filter((_, k) => k !== i))}><Trash2 size={16} /></button>
          </div>
        ))}
      </div>
      <div className="row wrap"><button className="btn sm" onClick={() => put([...types, { id: `t${Date.now().toString(36)}`, name: `Type ${types.length + 1}`, start: 4, end: 1 }])}><Plus size={16} /> Add type</button>
        <button className="btn ghost sm" onClick={() => put(DEFAULT_RIR_TYPES)}>Reset to defaults</button></div>
      <p className="faint xs">Existing plans keep their numbers. A type applies when you build a program or edit sessions and pick it for an exercise.</p>
    </section>
  );
}

/** Square, small JPEG from a chosen photo, kept as a data URL so it syncs with the account. */
async function toAvatar(file: File): Promise<string> {
  const bmp = await createImageBitmap(file);
  const n = 160, c = document.createElement("canvas"); c.width = c.height = n;
  const side = Math.min(bmp.width, bmp.height);
  c.getContext("2d")!.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, n, n);
  return c.toDataURL("image/jpeg", 0.82);
}
function ProfilePhoto() {
  const { avatar, setAvatar, say } = useStore();
  const file = useRef<HTMLInputElement>(null);
  return (
    <div className="row" style={{ gap: 12 }}>
      {avatar ? <img className="avatar" style={{ width: 56, height: 56 }} src={avatar} alt="Your photo" /> : <span className="avatar" style={{ width: 56, height: 56 }} aria-hidden="true">?</span>}
      <div className="row wrap" style={{ gap: 8 }}>
        <button className="btn sm" onClick={() => file.current?.click()}>{avatar ? "Change photo" : "Add a photo"}</button>
        {avatar && <button className="btn ghost sm" onClick={() => setAvatar(null)}>Remove photo</button>}
      </div>
      <input ref={file} type="file" accept="image/*" hidden onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; try { setAvatar(await toAvatar(f)); } catch { say("That image could not be read"); } }} />
    </div>
  );
}

function MyoSettings() {
  const { settings, setSettings } = useStore();
  return (
    <section className="stack" aria-label="Myo-reps">
      <div><p className="dim small">Tap a set number while logging to make it a myo-rep set: do your reps, rest a few seconds, add a mini-set, and repeat. These settings decide how such a set counts toward weekly volume and how long the rests are.</p></div>
      <div className="row" style={{ alignItems: "end" }}>
        <label className="field" style={{ flex: 1 }}><span>A myo set counts as (sets)</span><DecBox label="A myo set counts as (sets)" min={0} max={5} value={settings.myoSet ?? 1} onCommit={(n) => n != null && setSettings({ myoSet: n })} /></label>
        <label className="field" style={{ flex: 1 }}><span>Each mini-set adds (sets)</span><DecBox label="Each mini-set adds (sets)" min={0} max={2} value={settings.myoMini ?? 0} onCommit={(n) => n != null && setSettings({ myoMini: n })} /></label>
      </div>
      <label className="field"><span>Rest between mini-sets (seconds)</span><IntBox label="Rest between mini-sets (seconds)" min={5} max={120} value={settings.myoRest ?? 15} onCommit={(n) => n != null && setSettings({ myoRest: n })} /></label>
      <p className="faint xs">Example: 1 and 0 counts every myo set as one set. 0.5 and 0 counts it as half a set. 1 and 0.25 counts an activation set plus 4 mini-sets as 2 sets. This only changes the Volume view in Progress.</p>
    </section>
  );
}

function CoachRequest() {
  const say = useStore((s) => s.say);
  const [pending, setPending] = useState<boolean | null>(null);
  const [note, setNote] = useState("");
  const [open, setOpen] = useState(false);
  useEffect(() => { void api<{ pending: boolean }>("/api/coach-request").then((r) => setPending(r.pending)).catch(() => {}); }, []);
  if (pending) return <p className="dim small">Your coach request is waiting for approval.</p>;
  if (!open) return <button className="btn" onClick={() => setOpen(true)}>Request coach access</button>;
  return (
    <div className="stack" style={{ gap: 8 }}>
      <label className="field"><span>Tell the admin who you are (optional)</span><input className="input" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} /></label>
      <button className="btn primary" onClick={() => void api("/api/coach-request", { note }).then(() => { setPending(true); say("Request sent"); }).catch((e) => say(e.message))}>Send request</button>
    </div>
  );
}

function MealcostLink() {
  const mc = useMealcost();
  const say = useStore((s) => s.say);
  const [code, setCode] = useState("");
  return (
    <section className="stack">
      {mc.linked ? (
        <>
          <p className="small">Connected. Your weigh-ins from Mealcost appear in Progress, Bodyweight and feed PR checks and strength scores. {mc.count ? `${mc.count} weigh-ins` : ""}{mc.last ? `, last read ${new Date(mc.last).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}` : ""}.</p>
          {mc.error && <p role="alert" style={{ color: "var(--red)", margin: 0 }}>{mc.error}</p>}
          <p className="faint xs">A weigh-in typed in Ledger wins over Mealcost for the same day.</p>
          <div className="row wrap"><button className="btn" disabled={mc.busy} onClick={() => void syncMealcost().then((ok) => ok && say("Weight updated from Mealcost"))}>{mc.busy ? "Reading" : "Sync now"}</button>
            <button className="btn" onClick={() => { disconnectMealcost(); say("Mealcost disconnected"); }}>Disconnect</button></div>
        </>
      ) : (
        <>
          <p className="dim small">Read your weight log from Mealcost so you only weigh in once. You need to be signed in to Mealcost with sync on. The code is read-only, covers weight only, and stays on this device.</p>
          <ol className="small" style={{ margin: 0, paddingLeft: 20 }}><li>Open the Mealcost link page and create a code.</li><li>Paste it here.</li></ol>
          <div className="row wrap"><a className="btn" href={LINK_PAGE} target="_blank" rel="noreferrer">Open Mealcost</a></div>
          <div className="row"><input className="input" style={{ flex: 1 }} placeholder="Link code" aria-label="Mealcost link code" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value)} />
            <button className="btn primary" disabled={!code.trim() || mc.busy} onClick={() => connectMealcost(code).then(() => { setCode(""); say("Mealcost connected"); }).catch((e) => say(e.message))}>Connect</button></div>
          {mc.error && <p role="alert" style={{ color: "var(--red)", margin: 0 }}>{mc.error}</p>}
        </>
      )}
    </section>
  );
}

function FormulaSettings() {
  const { settings, setSettings } = useStore();
  const fx = settings.fx ?? { e1rm: "epley" as E1rmKey };
  const [custom, setCustom] = useState(fx.custom ?? "w * (1 + r / 30)");
  const [warm, setWarm] = useState(warmText(fx.warm));
  const patch = (p: Partial<typeof fx>) => setSettings({ fx: { ...fx, ...p } });
  const err = fx.e1rm === "custom" ? checkFormula(custom) : null;
  const warmOk = parseWarm(warm);
  const text = fx.e1rm === "custom" ? custom : E1RM_TEXT[fx.e1rm];
  const f = (() => { try { return compile(text); } catch { return null; } })();
  return (
    <section className="stack">
      <p className="dim small">These drive every estimate: e1RM on charts and PR checks, the rep max table, strength scores and warm-ups.</p>
      <label className="field"><span>Estimated 1RM formula</span>
        <select className="input" value={fx.e1rm} onChange={(e) => patch({ e1rm: e.target.value as E1rmKey })}>{(Object.keys(E1RM_LABEL) as E1rmKey[]).map((k) => <option key={k} value={k}>{E1RM_LABEL[k]}{k !== "custom" ? `: ${E1RM_TEXT[k]}` : ""}</option>)}</select></label>
      {fx.e1rm === "custom" && (
        <label className="field"><span>Your formula. Use w for the load and r for reps. You can use + - * / ^ ( ), exp, ln, sqrt, min, max.</span>
          <input className="input num" value={custom} spellCheck={false} onChange={(e) => { setCustom(e.target.value); if (!checkFormula(e.target.value)) patch({ custom: e.target.value }); }} />
          {err && <span role="alert" style={{ color: "var(--red)" }}>{err}</span>}</label>
      )}
      {f && !err && <p className="faint xs num">Preview: 100 x 3 = {est1rm(100, 3).toFixed(1)}, 100 x 5 = {est1rm(100, 5).toFixed(1)}, 100 x 10 = {est1rm(100, 10).toFixed(1)}. The rep max table is worked backwards from the same formula.</p>}
      <label className="row" style={{ gap: 8 }}><input type="checkbox" checked={!!fx.useRir} onChange={(e) => patch({ useRir: e.target.checked })} /><span>Add reps in reserve to the reps when estimating (a set of 5 at RIR 2 counts as 7)</span></label>
      <label className="field"><span>Strength score</span>
        <select className="input" value={fx.score ?? "dots"} onChange={(e) => patch({ score: e.target.value as ScoreKey })}>{(Object.keys(SCORE_LABEL) as ScoreKey[]).map((k) => <option key={k} value={k}>{SCORE_LABEL[k]}</option>)}</select></label>
      <label className="field"><span>Warm-up sets, as percent of the first working weight x reps</span>
        <input className="input num" value={warm} onChange={(e) => { setWarm(e.target.value); const w = parseWarm(e.target.value); if (w) patch({ warm: w }); }} />
        {!warmOk && <span role="alert" style={{ color: "var(--red)" }}>Use the form 40%x8, 60%x5, 80%x3.</span>}</label>
      <button className="btn" style={{ justifySelf: "start" }} onClick={() => { setSettings({ fx: undefined }); setCustom("w * (1 + r / 30)"); setWarm(warmText(DEFAULT_WARM)); }}>Reset to defaults</button>
    </section>
  );
}

export function More() {
  const st = useStore();
  const { settings, setSettings, sessions, split, muscleOf } = st;
  const [view, setView] = useView("more", "profile", ["profile", "training", "data"] as const);
  const [samples, setSamples] = useState(false);
  const [dl, setDl] = useState(false);
  const [code, setCode] = useState("");
  const acct = useSync();
  const showAll = useShowAdvanced(acct.user);
  const setAdv = useAdvanced((x) => x.set);
  const file = useRef<HTMLInputElement>(null);
  const dated = sortSessions(sessions).map((s) => ({ s, d: sessionDate(s, settings.mesoStart, split) }));
  const undated = dated.filter((x) => !x.d).length;

  const exportFitnotes = () => {
    const rows = ["Date,Exercise,Category,Weight (kg),Reps,Distance,Distance Unit,Time,Comment"];
    for (const { s, d } of dated) { if (!d) continue; for (const e of s.exercises) for (const x of e.sets) { if (x.warm || x.weight == null || !x.reps) continue;
      const kg = e.unit === "lb" ? x.weight * 0.45359 : x.weight; rows.push([d, csv(e.exercise), csv(muscleOf(e.exercise)), kg.toFixed(2), x.reps + x.myo.reduce((a, b) => a + b, 0), "", "", "", csv(`${s.name} W${s.week}${e.unit === "pin" ? " pin" : ""}${x.rir != null ? ` RIR${x.rir}` : ""}`)].join(",")); } }
    save("ledger-fitnotes.csv", rows.join("\n"), "text/csv");
  };
  const exportCsv = () => {
    const rows = ["meso,week,session,date,letter,exercise,muscle,set,warmup,weight,unit,reps,myo,rir,e1rm_kg"];
    for (const { s, d } of dated) for (const e of s.exercises) e.sets.forEach((x, i) => rows.push([s.meso, s.week, csv(s.name), d ?? "", e.letter, csv(e.exercise), csv(muscleOf(e.exercise)), x.warm ? "" : working(e.sets.slice(0, i + 1)).length, x.warm ? 1 : "", x.weight ?? "", e.unit ?? "kg", x.reps ?? "", csv(x.myo.join("+")), x.rir ?? "", x.weight && x.reps && !x.warm && e.unit !== "pin" ? est1rm(e.unit === "lb" ? x.weight * 0.45359 : x.weight, x.reps).toFixed(1) : ""].join(",")));
    save("ledger-log.csv", rows.join("\n"), "text/csv");
  };

  return (
    <div className="stack-lg">
      <div className="page-head"><div><h1>More</h1></div><Seg full value={view} onChange={setView} label="Section" options={[{ v: "profile", label: "Profile" }, { v: "training", label: "Training" }, { v: "data", label: "Data" }]} /></div>

      {view === "profile" && <>
      <section className="panel stack" style={{ padding: 10 }}>
        <h3>Account</h3>
        <div><b>{acct.user?.name}</b><div className="dim small">{acct.user?.email}{acct.user?.role === "coach" ? ", coach" : ""}</div></div>
        <p className="dim small" role="status">{acct.status === "syncing" ? "Syncing" : acct.status === "offline" ? "Offline. Changes sync when you are back online." : acct.status === "error" ? `Sync problem: ${acct.error}` : acct.last ? `Synced at ${new Date(acct.last).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` : "Not synced yet"}</p>
        <ProfilePhoto />
        <NotifyToggle />
        <Devices />
        {acct.user?.admin && <button className="btn" onClick={() => window.dispatchEvent(new CustomEvent("ledger:tab", { detail: "admin" }))}>Open admin dashboard</button>}
        {acct.user?.role === "athlete" && <CoachRequest />}
        {acct.user?.role === "coach" ? <p className="small">Your coach code is <b className="num" style={{ letterSpacing: ".1em" }}>{acct.user.invite}</b>. Clients enter it when they sign up.</p>
          : acct.user?.coachId ? <div className="item"><span className="small">Your coach: <b>{acct.user.coachName ?? "linked"}</b>. They can see your log, progress, profile and messages, and send you programs, feedback and plan changes. Leaving ends that access.</span><button className="btn sm" onClick={() => confirm("Stop sharing your log with your coach?") && api("/api/join", {}).then(() => { useSync.setState({ user: { ...acct.user!, coachId: null, coachName: null } }); })}>Leave coach</button></div>
            : <div className="row"><input className="input" style={{ maxWidth: 180 }} placeholder="Coach code" aria-label="Coach code" autoCapitalize="characters" value={code} onChange={(e) => setCode(e.target.value)} /><button className="btn" style={{ whiteSpace: "nowrap" }} disabled={!code.trim()} onClick={() => joinCoach(code.trim()).then(() => { st.say("Linked to your coach"); setCode(""); }).catch((e) => st.say(e.message))}>Join a coach</button></div>}
        <div className="row wrap"><button className="btn" onClick={() => void syncNow()}>Sync now</button><button className="btn" onClick={() => void logout()}>Log out</button></div>
        <div className="danger-zone"><p className="faint xs">Deleting removes your account and synced data from the server. This cannot be undone.</p>
          <button className="btn danger" onClick={() => confirm("Delete your account and all synced data? This cannot be undone. The copy on this device stays until you erase it.") && api("/api/account", undefined, "DELETE").then(() => logout(false)).catch((e) => st.say(e.message))}>Delete account</button></div>
      </section>


      <section className="panel stack" style={{ padding: 10 }}>
        <h3>App</h3>
        <label className="row" style={{ gap: 8, alignItems: "flex-start" }}>
          <input type="checkbox" style={{ marginTop: 4 }} checked={showAll} disabled={acct.user?.tools != null} onChange={(e) => setAdv(e.target.checked)} />
          <span><span>Show all tools</span><div className="faint xs">Adds Volume and the Library (exercises, machines, rep max) with the experimental bar path, pose and scale tools. Off keeps the app to Train, Plan, Progress and More.{acct.user?.tools != null ? " Set for your account by the admin." : ""}</div></span>
        </label>
        <div className="field"><span>Theme</span><Seg full value={settings.theme} onChange={(theme) => { setSettings({ theme }); }} options={[{ v: "auto", label: "System" }, { v: "dark", label: "Dark" }, { v: "light", label: "Light" }]} /></div>
        <div className="field"><span>Text size</span><Seg full value={settings.textSize ?? "m"} onChange={(textSize) => setSettings({ textSize })} options={[{ v: "s", label: "Small" }, { v: "m", label: "Normal" }, { v: "l", label: "Large" }, { v: "xl", label: "Larger" }]} label="Text size" /></div>
        <div className="field"><span>Language</span><Seg full value={getLang()} onChange={(l) => l !== getLang() && setLang(l)} options={[{ v: "en", label: "English" }, { v: "el", label: "Ελληνικά" }]} label="Language" /></div>
      </section>

      {acct.user?.role === "athlete" && <IntakeForm />}
      <ShareMine />
      <SharedWithMe />
      </>}

      {view === "training" && <>
      <section className="panel stack" style={{ padding: 10 }}>
        <h3>Training</h3>
        <div className="row between"><div><b>Progression mode</b><div className="dim small">{MODE_NAMES[settings.mode] ?? settings.mode}</div></div><ModeMenu value={settings.mode} onChange={(mode) => setSettings({ mode })} /></div>
        <label className="field"><span>Mesocycle start date (needed to date the old sessions)</span><input type="date" className="input" value={settings.mesoStart ?? ""} onChange={(e) => setSettings({ mesoStart: e.target.value || null })} /></label>
        <label className="row" style={{ gap: 8 }}><input type="checkbox" checked={settings.restNotify !== false} onChange={(e) => setSettings({ restNotify: e.target.checked })} /><span>Ring when the rest is over</span></label>
        {settings.restNotify !== false && <div className="field"><span>Ring sound (plays for 10 seconds at most)</span>
          <Seg full value={settings.restTone ?? "ringtone"} label="Ring sound" options={REST_TONES.map((t) => ({ v: t.v, label: t.label }))} onChange={(restTone: RestTone) => { setSettings({ restTone }); void primeAlarm().then(() => ringNow({ tone: restTone, force: true, once: true })); }} /></div>}
        <label className="row" style={{ gap: 8 }}><input type="checkbox" checked={settings.liveNotify !== false} onChange={(e) => setSettings({ liveNotify: e.target.checked })} /><span>Show the session in the notification bar</span></label>
        <label className="field"><span>Rest timer (seconds)</span><IntBox label="Rest timer (seconds)" min={15} max={3600} value={settings.restSec} onCommit={(n) => n != null && setSettings({ restSec: n })} /></label>
        <div className="row"><label className="field" style={{ flex: 1 }}><span>Bar (kg)</span><DecBox label="Bar (kg)" min={1} max={100} value={settings.bar} onCommit={(n) => n != null && setSettings({ bar: n })} /></label>
          <label className="field" style={{ flex: 2 }}><span>Plates per side (kg)</span><input className="input num" defaultValue={settings.plates.join(", ")} onBlur={(e) => setSettings({ plates: e.target.value.split(/[ ,]+/).map(Number).filter((n) => n > 0) })} /></label></div>
        <div className="field"><span>Effort scale</span><Seg full value={settings.effort ?? "rir"} onChange={(effort) => setSettings({ effort })} options={[{ v: "rir", label: "RIR" }, { v: "rpe", label: "RPE" }]} label="Effort scale" /></div>
      </section>

      <Fold title="Myo-reps" hint="How a myo set counts toward volume"><MyoSettings /></Fold>
      <Fold title="RIR types" hint="Effort targets across a block"><RirTypes /></Fold>
      <Fold title="Formulas" hint="e1RM, strength score and warm-ups"><FormulaSettings /></Fold>
      </>}

      {view === "data" && <>
      <section className="panel stack" style={{ padding: 10 }}>
        <h3>Your data</h3>
        <p className="dim small">Your log is stored on this device, works offline and syncs to your account. A backup file is still worth keeping. <a href="/privacy.html" target="_blank" rel="noreferrer" style={{ color: "var(--accent)" }}>Privacy notice</a>.</p>
        <div className="row wrap">
          <button className="btn" onClick={async () => save(`ledger-backup-${new Date().toISOString().slice(0, 10)}.json`, await st.exportAll(), "application/json")}><Download size={18} /> Backup (JSON)</button>
          <button className="btn" onClick={() => file.current?.click()}><Upload size={18} /> Restore backup</button>
          <button className="btn" onClick={exportCsv}><Download size={18} /> Log as CSV</button>
          <button className="btn" onClick={exportFitnotes} disabled={undated === dated.length}><Download size={18} /> FitNotes CSV</button>
          <FitNotesImport />
        </div>
        {undated > 0 && <p className="faint xs">{undated} older sessions have no date. Set the mesocycle start date above and they are dated by your weekly split.</p>}
        <input ref={file} type="file" accept="application/json" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; try { await st.importAll(await f.text()); st.say("Backup restored"); } catch (err) { st.say((err as Error).message); } e.target.value = ""; }} />
        <button className="btn" style={{ justifySelf: "start" }} onClick={() => setSamples(true)}>Load sample data</button>
        {samples && <SamplePicker onClose={() => setSamples(false)} />}
        <button className="btn danger" style={{ justifySelf: "start" }} onClick={() => confirm("Erase all your data, on this device and in your account? Back up first if you want to keep it.") && st.resetAll()}>Erase all data</button>
      </section>

      <Fold title="Heart rate sensor" hint="Live heart rate from a watch or strap"><HeartRateSettings /></Fold>
      <Fold title="Mealcost" hint="Read your weigh-ins from Mealcost"><MealcostLink /></Fold>

      <section className="panel stack" style={{ padding: 10 }}>
        <h3>App updates</h3>
        <p className="dim small">Version: build {BUILD}{isNative ? " (Android app)" : ""}. {canUpdate ? "Updates download from GitHub and install over the current app. Your data stays." : "The web app updates itself. Reload after a new release if it has not already."}</p>
        {st.updateNote && <p className="small" role="status">{st.updateNote}</p>}
        <div className="row wrap"><button className="btn" onClick={async () => {
          try {
            if (canUpdate) { const u = await checkUpdate(true); useStore.setState({ update: u, updateNote: u && !u.available ? `You have the latest version (build ${u.current}).` : u ? `Build ${u.latest} is ready.` : "" }); }
            else { const r = await checkWebUpdate(); useStore.setState({ updateNote: r === "unsupported" ? "Update checks work once the app is installed from the website." : "Checked. If a newer version exists it installs and reloads in a moment." }); }
          } catch { useStore.setState({ updateNote: "Could not check for updates. Try again when online." }); }
        }}>Check for updates</button>
        {st.update?.available && <button className="btn primary" disabled={dl} onClick={() => { setDl(true); st.say("Downloading the update. The installer opens when it is done."); installUpdate(st.update!.url).then((r) => r.needsPermission && st.say("Allow installs from Ledger, then tap Download again")).catch((e) => { st.say(`Download failed (${(e as Error)?.message || "unknown error"}). Opening it in your browser.`); void openApkInBrowser(st.update!.url).catch(() => {}); }).finally(() => setDl(false)); }}>{dl ? "Downloading" : `Download build ${st.update.latest}`}</button>}</div>
      </section>

      {!isNative && (
        <section className="panel stack" style={{ padding: 10 }}>
          <h3>Get the app</h3>
          <p className="dim small">Android: download the APK, open it and allow installs from your browser when asked. Updates then install from inside the app. iPhone and iPad: in Safari tap Share, then Add to Home Screen. On a computer, use the install icon in the address bar.</p>
          <a className="btn primary" style={{ justifySelf: "start" }} href={APK_URL}><Download size={18} /> Download for Android</a>
        </section>
      )}
      </>}
    </div>
  );
}

import { useEffect, useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { useData } from "../lib/view";
import { useStore } from "../store";
import { isoDate } from "../lib/math";
import { AREAS, BODY_FIELDS, FIELD, PAIN_KINDS, change, isActive, rolling, seriesOf, sortPains, type BodyKey } from "../lib/body";
import type { Pain } from "../types";
import { Seg, Sheet } from "./common";
import { COLORS, MultiChart } from "./charts";

const DAY = 864e5;
const dayNum = (d: string) => Math.round(new Date(d + "T12:00:00").getTime() / DAY);
const fmtDay = (n: number) => new Date(n * DAY).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "2-digit" });
const show = (k: BodyKey, v: number) => `${v.toFixed(FIELD[k].dec)}${FIELD[k].unit ? ` ${FIELD[k].unit}` : ""}`;
const toNum = (t: string) => { const n = Number(t.trim().replace(",", ".")); return t.trim() && Number.isFinite(n) ? n : null; };

/** Body rows plus the weigh-ins that came from elsewhere (older entries, Mealcost), so the charts show every weight. */
function useRows() {
  const { body, bodyweight } = useData();
  return useMemo(() => {
    const m = new Map(body.map((b) => [b.date, b]));
    for (const w of bodyweight) { const r = m.get(w.date); if (!r) m.set(w.date, { id: w.date, athleteId: w.athleteId, date: w.date, updated: 0, kg: w.kg }); else if (r.kg == null) m.set(w.date, { ...r, kg: w.kg }); }
    return [...m.values()].sort((a, b) => a.date.localeCompare(b.date));
  }, [body, bodyweight]);
}

/** Enter today's numbers, or fix an earlier day. Leave a box empty to skip it. */
function DayLog() {
  const { body, saveBody } = useData();
  const say = useStore((s) => s.say);
  const today = isoDate(new Date());
  const [date, setDate] = useState(today);
  const row = body.find((b) => b.date === date);
  const fresh = () => Object.fromEntries(BODY_FIELDS.map((f) => [f.key, row?.[f.key] != null ? String(row[f.key]) : ""])) as Record<BodyKey, string>;
  const [v, setV] = useState<Record<BodyKey, string>>(fresh);
  const [note, setNote] = useState(row?.note ?? "");
  const [tape, setTape] = useState(false);
  useEffect(() => { setV(fresh()); setNote(row?.note ?? ""); /* eslint-disable-next-line */ }, [date, row?.updated]);
  const save = () => {
    const patch: Partial<Record<BodyKey, number | null>> & { note: string } = { note };
    for (const f of BODY_FIELDS) { const n = toNum(v[f.key]); patch[f.key] = n != null && n >= f.min && n <= f.max ? n : null; }
    saveBody(date, patch);
    say(date === today ? "Today saved" : `${date} saved`);
  };
  const bad = BODY_FIELDS.filter((f) => { const n = toNum(v[f.key]); return v[f.key].trim() !== "" && (n == null || n < f.min || n > f.max); });
  const box = (k: BodyKey) => { const f = FIELD[k]; return (
    <label key={k} className="field"><span className="xs">{f.label}{f.unit ? ` (${f.unit})` : ""}</span>
      <input className="input num" inputMode="decimal" aria-label={f.label} aria-invalid={bad.includes(f) || undefined} value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} /></label>
  ); };
  return (
    <section className="panel stack" style={{ padding: 16 }} aria-label="Log your day">
      <div className="row between wrap"><h2>{date === today ? "Today" : "Log a day"}</h2>
        <input className="input" type="date" aria-label="Date" style={{ width: "auto" }} value={date} max={today} onChange={(e) => e.target.value && setDate(e.target.value)} /></div>
      <div className="cardio-grid">{BODY_FIELDS.filter((f) => f.group === "daily").map((f) => box(f.key))}</div>
      {tape
        ? <div className="stack" style={{ gap: 8 }}><span className="small dim"><b>Tape measurements</b>, in cm. Same spot, same time of day, relaxed.</span><div className="cardio-grid">{BODY_FIELDS.filter((f) => f.group === "tape").map((f) => box(f.key))}</div></div>
        : <button className="btn ghost sm" style={{ justifySelf: "start" }} onClick={() => setTape(true)}>Add measurements (waist, arms, thighs...)</button>}
      <label className="field"><span className="xs">Note</span><input className="input" maxLength={500} placeholder="Slept badly, travel day, new scale" value={note} onChange={(e) => setNote(e.target.value)} /></label>
      {bad.length > 0 && <p className="small" style={{ color: "var(--red)" }}>Check {bad.map((f) => f.label.toLowerCase()).join(", ")}: {bad[0].min} to {bad[0].max} {bad[0].unit}.</p>}
      <button className="btn primary" disabled={bad.length > 0} onClick={save}>Save</button>
    </section>
  );
}

/** Latest numbers with the change over the last month. */
function Tiles() {
  const body = useRows();
  const keys: BodyKey[] = ["kg", "restHr", "sleepH", "waist", "bf"];
  const items = keys.map((k) => ({ k, c: change(seriesOf(body, k), 30) })).filter((x) => x.c);
  if (!items.length) return null;
  return (
    <div className="cardio-tiles">
      {items.map(({ k, c }) => (
        <div key={k}><span className="faint xs">{FIELD[k].label}</span><b className="num">{show(k, c!.latest)}</b>
          <span className="faint xs num">{c!.delta === 0 ? fmtDay(dayNum(c!.date)) : `${c!.delta > 0 ? "+" : ""}${c!.delta.toFixed(FIELD[k].dec)} since ${fmtDay(dayNum(c!.since))}`}</span></div>
      ))}
    </div>
  );
}

function Trends() {
  const body = useRows();
  const withData = BODY_FIELDS.filter((f) => body.some((b) => b[f.key] != null));
  const [key, setKey] = useState<BodyKey>("kg");
  const [range, setRange] = useState(3);
  if (!withData.length) return <p className="dim small">No numbers yet. Save a day above and the charts start here.</p>;
  const k = withData.some((f) => f.key === key) ? key : withData[0].key;
  const all = seriesOf(body, k);
  const last = all.length ? dayNum(all[all.length - 1].date) : 0;
  const pts = all.filter((p) => !range || dayNum(p.date) >= last - range * 30);
  const f = FIELD[k];
  const dec = (n: number) => n.toFixed(f.dec);
  const series = [{ name: f.label, color: COLORS[0], unit: f.unit, pts: pts.map((p) => ({ x: dayNum(p.date), y: p.v, label: fmtDay(dayNum(p.date)) })) }];
  if (k === "kg" || k === "restHr") series.push({ name: "7 day average", color: COLORS[1], unit: f.unit, pts: rolling(all, 7).filter((p) => !range || dayNum(p.date) >= last - range * 30).map((p) => ({ x: dayNum(p.date), y: p.v, label: fmtDay(dayNum(p.date)) })) });
  const ranges = [{ v: 1, label: "1M" }, { v: 3, label: "3M" }, { v: 6, label: "6M" }, { v: 12, label: "1Y" }, { v: 0, label: "All" }];
  return (
    <section className="panel stack" style={{ padding: 16 }}>
      <div className="row between wrap"><h2>{f.label}</h2>{pts.length > 0 && <span className="pill acc num">{dec(pts[pts.length - 1].v)} {f.unit}</span>}</div>
      <div className="row wrap">
        <label className="field" style={{ minWidth: 170 }}><span className="xs">Number</span>
          <select className="input" value={k} onChange={(e) => setKey(e.target.value as BodyKey)}>{withData.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}</select></label>
        <Seg value={range} onChange={setRange} label="Range" options={ranges} />
      </div>
      {series.length > 1 && <div className="row wrap" style={{ gap: 12 }}>{series.map((s) => <span key={s.name} className="row xs" style={{ gap: 8 }}><span style={{ width: 12, height: 12, borderRadius: 3, background: s.color }} />{s.name}</span>)}</div>}
      {pts.length >= 2 ? <MultiChart series={series} xKind="date" xLabel={fmtDay} /> : <p className="dim small">{pts.length === 1 ? `One entry so far (${dec(pts[0].v)} ${f.unit}). Log another day to see a trend.` : "No entries in this range."}</p>}
    </section>
  );
}

/** First and latest value of every tape measurement. */
function Tape() {
  const body = useRows();
  const rows = BODY_FIELDS.filter((f) => f.group === "tape").map((f) => ({ f, s: seriesOf(body, f.key) })).filter((x) => x.s.length);
  if (!rows.length) return null;
  return (
    <section className="panel stack" style={{ padding: 16 }}>
      <h3>Measurements</h3>
      <table className="t"><thead><tr><th>Where</th><th>First</th><th>Latest</th><th>Change</th></tr></thead><tbody>
        {rows.map(({ f, s }) => { const a = s[0], b = s[s.length - 1], d = b.v - a.v; return (
          <tr key={f.key}><td>{f.label}<div className="faint xs">{fmtDay(dayNum(b.date))}</div></td><td className="num">{a.v.toFixed(f.dec)}</td><td className="num"><b>{b.v.toFixed(f.dec)}</b></td><td className="num">{s.length > 1 ? `${d > 0 ? "+" : ""}${d.toFixed(f.dec)}` : "-"}</td></tr>
        ); })}
      </tbody></table>
    </section>
  );
}

function PainForm({ start, onClose }: { start?: Pain; onClose: () => void }) {
  const { savePain } = useData();
  const say = useStore((s) => s.say);
  const today = isoDate(new Date());
  const [area, setArea] = useState(start?.area ?? "");
  const [kind, setKind] = useState<Pain["kind"]>(start?.kind ?? "pain");
  const [level, setLevel] = useState(start?.level ?? 3);
  const [date, setDate] = useState(start?.date ?? today);
  const [trigger, setTrigger] = useState(start?.trigger ?? "");
  const [note, setNote] = useState(start?.note ?? "");
  const ok = area.trim().length > 0;
  return (
    <Sheet title={start ? "Edit" : "Report a pain or issue"} onClose={onClose}>
      <p className="dim small">Your coach can see this. Use it for pain, tightness, an injury, or anything that limits training.</p>
      <label className="field"><span>Where</span>
        <input className="input" list="pain-areas" maxLength={40} value={area} placeholder="Left knee, lower back" onChange={(e) => setArea(e.target.value)} />
        <datalist id="pain-areas">{AREAS.map((a) => <option key={a} value={a} />)}</datalist></label>
      <div className="row wrap" style={{ gap: 6 }}>{AREAS.slice(0, 9).map((a) => <button key={a} className="btn sm ghost" onClick={() => setArea(a)}>{a}</button>)}</div>
      <Seg value={kind} onChange={setKind} label="Kind" options={PAIN_KINDS.map((k) => ({ v: k.id, label: k.label }))} />
      <label className="field"><span>How bad: <b className="num">{level}</b> of 10 <span className="faint xs">{level === 0 ? "gone" : level <= 3 ? "mild" : level <= 6 ? "moderate" : "severe"}</span></span>
        <input type="range" min={0} max={10} step={1} value={level} aria-label="Severity out of 10" onChange={(e) => setLevel(Number(e.target.value))} /></label>
      <label className="field"><span>Since</span><input className="input" type="date" max={today} value={date} onChange={(e) => e.target.value && setDate(e.target.value)} /></label>
      <label className="field"><span>What brings it on</span><input className="input" maxLength={120} value={trigger} placeholder="Deep squats, sitting long, overhead press" onChange={(e) => setTrigger(e.target.value)} /></label>
      <label className="field"><span>Details</span><textarea className="input" rows={3} maxLength={1000} value={note} placeholder="When it started, what it feels like, what helps" onChange={(e) => setNote(e.target.value)} /></label>
      <button className="btn primary" disabled={!ok} onClick={() => { savePain({ id: start?.id, area, kind, level, date, trigger, note, resolved: start?.resolved }); say("Saved. Your coach can see it."); onClose(); }}>Save</button>
    </Sheet>
  );
}

/** Pains and issues the lifter noted. The coach sees the same list. */
function Pains() {
  const { pains, readOnly, savePain, deletePain } = useData();
  const say = useStore((s) => s.say);
  const [edit, setEdit] = useState<Pain | "new" | null>(null);
  const [old, setOld] = useState(false);
  const list = useMemo(() => sortPains(pains), [pains]);
  const active = list.filter(isActive), done = list.filter((p) => !isActive(p));
  const today = isoDate(new Date());
  const card = (p: Pain) => (
    <div key={p.id} className="panel stack" style={{ padding: 12, gap: 6 }}>
      <div className="row between" style={{ flexWrap: "nowrap", alignItems: "start", gap: 8 }}>
        <div style={{ minWidth: 0 }}><b>{p.area}</b> <span className="pill">{PAIN_KINDS.find((k) => k.id === p.kind)?.label}</span> {isActive(p) ? <span className={`pill ${p.level >= 7 ? "warn" : p.level >= 4 ? "" : "ok"}`}>{p.level}/10</span> : <span className="pill ok">Resolved {p.resolved}</span>}
          <div className="faint xs">Since {p.date}{p.trigger ? `. Brought on by ${p.trigger.toLowerCase()}` : ""}</div></div>
      </div>
      {p.note && <div className="dim small" style={{ whiteSpace: "pre-line", overflowWrap: "anywhere" }}>{p.note}</div>}
      {!readOnly && <div className="row" style={{ gap: 4 }}>
        {isActive(p) && <button className="btn sm" onClick={() => { savePain({ ...p, resolved: today, level: 0 }); say("Marked as gone"); }}>It is gone</button>}
        <button className="btn sm ghost" onClick={() => setEdit(p)}>Update</button>
        <button className="btn sm ghost icon" aria-label={`Delete ${p.area}`} onClick={() => confirm(`Delete ${p.area}?`) && deletePain(p.id)}><Trash2 size={16} /></button>
      </div>}
    </div>
  );
  return (
    <section className="panel stack" style={{ padding: 16 }} aria-label="Pains and issues">
      <div className="row between wrap"><h2>Pains and issues{active.length ? ` (${active.length})` : ""}</h2>{!readOnly && <button className="btn sm primary" onClick={() => setEdit("new")}><Plus size={16} /> Report</button>}</div>
      {!list.length && <p className="dim small">{readOnly ? "Nothing reported." : "Nothing noted. Tell your coach when something hurts, feels tight or limits a lift."}</p>}
      {active.map(card)}
      {done.length > 0 && (old ? <>{done.map(card)}<button className="btn ghost sm" onClick={() => setOld(false)}>Hide resolved</button></> : <button className="btn ghost sm" style={{ justifySelf: "start" }} onClick={() => setOld(true)}>Show {done.length} resolved</button>)}
      {edit && <PainForm start={edit === "new" ? undefined : edit} onClose={() => setEdit(null)} />}
    </section>
  );
}

/** Body numbers, measurements and pains. */
export function BodyProgress() {
  const { readOnly } = useData();
  return (
    <div className="stack-lg">
      {!readOnly && <DayLog />}
      <Pains />
      <Tiles />
      <Trends />
      <Tape />
    </div>
  );
}

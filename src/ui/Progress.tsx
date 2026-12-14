import { useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import { E1RM_LABEL, formulas } from "../lib/formulas";
import { useData } from "../lib/view";
import type { Session } from "../types";
import { bestE1rm, fmtW, topSet, workedSets } from "../lib/math";
import { sessionDate, sortSessions } from "../lib/selectors";
import { Seg, useView } from "./common";
import { muscleColor } from "../lib/groups";
import { variantTag } from "../lib/mech";
import { COLORS, Mark, MultiChart, type Series } from "./charts";
import { Volume } from "./Volume";
import { useSync } from "../sync";
import { useShowAdvanced } from "../lib/mode";
import { Records, Strength } from "./Strength";
import { CardioProgress } from "./CardioProgress";
import { BodyProgress } from "./BodyProgress";

const MAX_SERIES = 6;
const DAY = 864e5;

/** one row of the picker: a lift (all its variations), or one variation of it, which is the lift's key plus ::id */
type Opt = { key: string; label: string; count: number; depth: 0 | 1 };
const KEY_SEP = "::";
const split2 = (key: string): [string, string | undefined] => { const i = key.indexOf(KEY_SEP); return i < 0 ? [key, undefined] : [key.slice(0, i), key.slice(i + KEY_SEP.length)]; };

/** Dropdown with search and checkboxes, so any number of lifts and variations can be browsed and a few overlaid. */
function LiftPicker({ options, value, onChange, labelOf }: { options: Opt[]; value: string[]; onChange: (v: string[]) => void; labelOf: (key: string) => string }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const list = options.filter((o) => !q || (o.depth ? `${split2(o.key)[0]} ${o.label}` : o.label).toLowerCase().includes(q.toLowerCase()));
  const toggle = (n: string) => onChange(value.includes(n) ? value.filter((x) => x !== n) : value.length >= MAX_SERIES ? value : [...value, n]);
  return (
    <div className="stack" style={{ gap: 8 }}>
      <button className="btn" aria-expanded={open} aria-haspopup="listbox" onClick={() => setOpen(!open)} style={{ justifyContent: "space-between", width: "100%" }}>
        <span>{value.length === 0 ? "Choose lifts" : value.length === 1 ? labelOf(value[0]) : `${labelOf(value[0])} + ${value.length - 1} more`}</span><ChevronDown size={18} style={{ transform: open ? "rotate(180deg)" : undefined }} />
      </button>
      {open && (
        <div className="panel stack" style={{ padding: 12, gap: 8 }}>
          <input className="input" placeholder="Search lifts" aria-label="Search lifts" autoFocus value={q} onChange={(e) => setQ(e.target.value)} />
          <div role="listbox" aria-multiselectable="true" aria-label="Lifts" style={{ maxHeight: 280, overflowY: "auto" }}>
            {list.map((o) => (
              <label key={o.key} className="row between" style={{ padding: "8px 4px", paddingLeft: o.depth ? 30 : 4, cursor: "pointer", gap: 8 }}>
                <span className="row" style={{ gap: 8 }}><input type="checkbox" checked={value.includes(o.key)} disabled={!value.includes(o.key) && value.length >= MAX_SERIES} onChange={() => toggle(o.key)} /><span className={o.depth ? "dim small" : undefined}>{o.depth ? o.label : o.label}</span></span>
                <span className="faint xs num">{o.count}</span>
              </label>
            ))}
            {list.length === 0 && <p className="dim small">No lifts match.</p>}
          </div>
          <div className="row between"><span className="faint xs">Pick up to {MAX_SERIES} lifts or variations to overlay them.</span><button className="btn sm ghost" onClick={() => onChange([])} disabled={!value.length}>Clear</button></div>
        </div>
      )}
    </div>
  );
}

const fmtDate = (t: number) => new Date(t * DAY).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "2-digit" });

function Trends() {
  const { sessions, settings, split, library } = useData();
  const done = useMemo(() => sortSessions(sessions.filter((s) => s.status === "done")), [sessions]);
  const { counts, per } = useMemo(() => {
    const m: Record<string, number> = {}, per: Record<string, Record<string, number>> = {};
    for (const s of done) for (const e of s.exercises) if (workedSets(e).length) {
      m[e.exercise] = (m[e.exercise] ?? 0) + 1;
      const v = (per[e.exercise] ??= {});
      v[e.variant ?? ""] = (v[e.variant ?? ""] ?? 0) + 1;
    }
    return { counts: Object.entries(m).sort((a, b) => b[1] - a[1]), per };
  }, [done]);
  /** which variations of a lift were logged, untagged first then in library order; with two or more, each gets its own marker shape */
  const order = useMemo(() => {
    const o: Record<string, string[]> = {};
    for (const n of Object.keys(per)) {
      const ids = Object.keys(per[n]);
      const known = (library[n]?.variants ?? []).map((v) => v.id);
      o[n] = [...ids.filter((i) => i === ""), ...known.filter((i) => ids.includes(i)), ...ids.filter((i) => i && !known.includes(i))];
    }
    return o;
  }, [per, library]);
  const varName = (n: string, vid: string) => variantTag(library[n], vid) || "Other";
  const labelOf = (key: string) => { const [n, v] = split2(key); return v === undefined ? n : `${n}, ${varName(n, v)}`; };
  const options: Opt[] = useMemo(() => counts.flatMap(([n, c]): Opt[] => {
    const tagged = (order[n] ?? []).filter((v) => v);
    const rows: Opt[] = [{ key: n, label: n, count: c, depth: 0 }];
    if (tagged.length) for (const v of order[n]) rows.push({ key: `${n}${KEY_SEP}${v}`, label: v ? varName(n, v) : "No variation", count: per[n][v], depth: 1 });
    return rows;
  }), [counts, order, per, library]); // eslint-disable-line react-hooks/exhaustive-deps
  const [sel, setSel] = useState<string[]>([]);
  const chosen = sel.filter((k) => options.some((o) => o.key === k));
  const active = chosen.length ? chosen : counts[0] ? [counts[0][0]] : [];
  const dates = useMemo(() => new Map(done.map((s) => [s.id, sessionDate(s, settings.mesoStart, split)])), [done, settings.mesoStart, split]);
  const hasDates = done.some((s) => dates.get(s.id));
  const [xKind, setXKind] = useState<"date" | "session">(hasDates ? "date" : "session");
  const kind = xKind === "date" && hasDates ? "date" : "session";
  const [range, setRange] = useState(0);
  const [rel, setRel] = useState(false);

  const dayOf = (s: Session) => { const d = dates.get(s.id); return d ? Math.round(new Date(d + "T12:00:00").getTime() / DAY) : null; };
  const lastDay = Math.max(0, ...done.map((s) => dayOf(s) ?? 0));
  const cutoff = range ? (kind === "date" ? lastDay - range * 30 : done.length - range) : -Infinity;
  /** a lift is drawn in its muscle's colour; a second lift of the same muscle gets a lighter or darker shade of it */
  const lineColor = (key: string, i: number) => {
    const m = library[split2(key)[0]]?.muscle;
    if (!m) return COLORS[i % COLORS.length];
    const mc = muscleColor(m);
    if (active.findIndex((k) => library[split2(k)[0]]?.muscle === m) === i) return mc;
    return `color-mix(in srgb, ${mc} 55%, ${i % 2 ? "white" : "black"})`;
  };
  const series: Series[] = active.map((key, i) => {
    const [name, vid] = split2(key);
    const ord = order[name] ?? [];
    const raw: { x: number; y: number; label: string; unit: string; mark: number; tag?: string }[] = [];
    done.forEach((s, idx) => {
      const e = s.exercises.find((x) => x.exercise === name && (vid === undefined || (x.variant ?? "") === vid) && workedSets(x).length);
      if (!e) return;
      const x = kind === "date" ? dayOf(s) : idx;
      const y = bestE1rm(e) ?? topSet(e)?.weight ?? 0;
      if (x == null || y <= 0 || x < cutoff) return;
      raw.push({ x, y, label: kind === "date" ? fmtDate(x) : `M${s.meso.slice(1)} W${s.week}`, unit: e.unit === "pin" ? "pin" : e.unit === "lb" ? "lb" : "kg", mark: ord.length > 1 ? Math.max(0, ord.indexOf(e.variant ?? "")) : 0, tag: e.variant ? varName(name, e.variant) : undefined });
    });
    const base = raw[0]?.y || 1;
    return { name: labelOf(key), color: lineColor(key, i), unit: rel ? "%" : raw[0]?.unit ?? "kg", pts: raw.map((p) => ({ x: p.x, y: rel ? (p.y / base) * 100 : p.y, label: p.label, mark: p.mark, tag: p.tag })) };
  });
  const xLabel = (x: number) => (kind === "date" ? fmtDate(x) : (() => { const s = done[Math.max(0, Math.min(done.length - 1, x))]; return s ? `M${s.meso.slice(1)} W${s.week}` : ""; })());
  const rows = useMemo(() => { const [n, v] = split2(active[0] ?? ""); return done.flatMap((s) => s.exercises.filter((e) => e.exercise === n && (v === undefined || (e.variant ?? "") === v) && workedSets(e).length).map((e) => ({ s, e }))); }, [done, active[0]]);
  /** exercises on the chart whose points use more than one shape, with the variation each shape stands for */
  const shapes = useMemo(() => [...new Set(active.map((k) => split2(k)[0]))].filter((n) => (order[n]?.length ?? 0) > 1).map((n) => ({ n, items: order[n].map((v, i) => ({ mark: i, name: v ? varName(n, v) : "No variation" })) })), [active, order, library]); // eslint-disable-line react-hooks/exhaustive-deps

  const prs = useMemo(() => {
    const best: Record<string, { e1: number; w: number; r: number; where: string; name: string; tag: string }> = {};
    // a best per variation: the low bar squat record is not hidden behind a bigger high bar one
    for (const s of sessions) for (const e of s.exercises) { const v = bestE1rm(e); const t = topSet(e); const k = `${e.exercise}${KEY_SEP}${e.variant ?? ""}`; if (v && t && (!best[k] || v > best[k].e1)) best[k] = { e1: v, w: t.weight!, r: t.reps!, where: `M${s.meso.slice(1)} W${s.week}`, name: e.exercise, tag: e.variant ? variantTag(library[e.exercise], e.variant) : "" }; }
    return Object.entries(best).sort((a, b) => b[1].e1 - a[1].e1).slice(0, 12);
  }, [sessions, library]);
  const sessionRanges = [{ v: 10, label: "Last 10" }, { v: 20, label: "Last 20" }, { v: 40, label: "Last 40" }, { v: 0, label: "All" }];
  const dateRanges = [{ v: 1, label: "1M" }, { v: 3, label: "3M" }, { v: 6, label: "6M" }, { v: 12, label: "1Y" }, { v: 0, label: "All" }];
  return (
    <div className="stack-lg">
      <p className="sub">Estimated 1RM by the {E1RM_LABEL[formulas().e1rm]} formula (change it under More, Training). Pin-stack lifts chart the pin position.</p>
      <section className="stack">
        <LiftPicker options={options} value={chosen} onChange={setSel} labelOf={labelOf} />
        {chosen.length > 1 && <Seg value={rel ? "rel" : "abs"} onChange={(v) => setRel(v === "rel")} label="Scale" options={[{ v: "abs", label: "Actual load" }, { v: "rel", label: "% of first" }]} />}
      </section>
      {active.length > 0 && <section className="panel stack" style={{ padding: 10 }}>
        <div className="row between wrap">
          <h2>{active.length === 1 ? labelOf(active[0]) : "Comparison"}</h2>
          {series.length === 1 && series[0].pts.length > 0 && <span className="row" style={{ gap: 8 }}>{series[0].pts.length > 1 && (() => { const d = series[0].pts[series[0].pts.length - 1].y - series[0].pts[0].y; return d === 0 ? null : <span className="num" style={{ color: d > 0 ? "var(--grn)" : "var(--red)", fontWeight: 700 }} aria-label={`${d > 0 ? "up" : "down"} ${Math.abs(d).toFixed(1)} ${series[0].unit} over this range`}>{d > 0 ? "\u25B2" : "\u25BC"} {Math.abs(d).toFixed(1)} {series[0].unit}</span>; })()}<span className="pill acc num">{series[0].pts[series[0].pts.length - 1].y.toFixed(1)} {series[0].unit}</span></span>}
        </div>
        <div className="row wrap">
          <Seg value={kind} onChange={(v) => { setXKind(v); setRange(0); }} label="X axis" options={([{ v: "date", label: "Date" }, { v: "session", label: "Session" }] as const).filter((o) => o.v === "session" || hasDates).map((o) => ({ v: o.v as "date" | "session", label: o.label }))} />
          <Seg value={range} onChange={setRange} label="Range" options={kind === "date" ? dateRanges : sessionRanges} />
        </div>
        {series.length > 1 && <div className="row wrap" style={{ gap: 12 }}>{series.map((s) => <span key={s.name} className="row xs" style={{ gap: 8 }}><span style={{ width: 12, height: 12, borderRadius: 3, background: s.color }} />{s.name}</span>)}</div>}
        {shapes.length > 0 && <div className="row wrap xs dim" style={{ gap: 12 }} aria-label="Marker shapes">{shapes.map((g) => <span key={g.n} className="row" style={{ gap: 10 }}>{g.items.map((it) => <span key={it.mark} className="row" style={{ gap: 4 }}><svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><Mark kind={it.mark} x={7} y={7} r={3.5} color="var(--dim)" filled={false} /></svg>{shapes.length > 1 ? `${g.n}, ` : ""}{it.name}</span>)}</span>)}</div>}
        <MultiChart series={series} xKind={kind} xLabel={xLabel} />
        {active.length === 1 && <table className="t"><thead><tr><th>Session</th><th>Top set</th><th>Sets</th></tr></thead><tbody>
          {rows.slice(-8).reverse().map(({ s, e }, i) => { const t = topSet(e); const d = dates.get(s.id); return <tr key={i}><td>M{s.meso.slice(1)} W{s.week}, {s.name}<div className="faint xs">{d ?? ""}</div></td><td className="num"><b>{t ? `${fmtW(t.weight)} x ${t.reps}` : "-"}</b></td><td className="num">{workedSets(e).length}</td></tr>; })}
        </tbody></table>}
      </section>}
      {counts.length === 0 && <p className="dim">Nothing logged yet. Finish a session to start the charts.</p>}
      <section className="panel stack" style={{ padding: 10 }}>
        <h3>Best lifts</h3>
        <table className="t"><thead><tr><th>Lift</th><th>Best set</th><th>e1RM</th></tr></thead><tbody>{prs.map(([k, p]) => <tr key={k}><td>{p.name}{p.tag && <span className="vtag">{p.tag}</span>}<div className="faint xs">{p.where}</div></td><td className="num">{fmtW(p.w)} x {p.r}</td><td className="num"><b>{p.e1.toFixed(1)}</b></td></tr>)}</tbody></table>
      </section>
    </div>
  );
}

export function Progress() {
  const adv = useShowAdvanced(useSync((s) => s.user));
  const views = adv ? (["trends", "volume", "strength", "cardio", "body", "records"] as const) : (["trends", "strength", "cardio", "body", "records"] as const);
  const [view, setView] = useView<"trends" | "volume" | "strength" | "cardio" | "body" | "records">("progress", "trends", views);
  const all = [{ v: "trends", label: "Trends" }, { v: "volume", label: "Volume" }, { v: "strength", label: "Strength" }, { v: "cardio", label: "Cardio" }, { v: "body", label: "Body" }, { v: "records", label: "Records" }] as const;
  return (
    <div className="stack-lg">
      <div className="page-head"><div><h1>Progress</h1></div><Seg full value={view} onChange={setView} label="View" options={all.filter((o) => (views as readonly string[]).includes(o.v)).map((o) => ({ v: o.v, label: o.label }))} /></div>
      {view === "trends" ? <Trends /> : view === "volume" ? <Volume /> : view === "strength" ? <Strength /> : view === "cardio" ? <CardioProgress /> : view === "body" ? <BodyProgress /> : <Records />}
    </div>
  );
}

import { useMemo, useState } from "react";
import { useData } from "../lib/view";
import { ALL_METRICS, METRICS, modeOf, resultLine, speedOf, type MetricKey } from "../lib/cardio";
import { Seg } from "./common";
import { BarChart, MultiChart } from "./charts";

const DAY = 864e5;
const dayNum = (d: string) => Math.round(new Date(d + "T12:00:00").getTime() / DAY);
const fmtDay = (n: number) => new Date(n * DAY).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "2-digit" });
/** Monday of the week a day number falls in. */
const weekStart = (n: number) => n - ((new Date(n * DAY).getUTCDay() + 6) % 7);

type Metric = "sec" | MetricKey;
const LABEL: Record<Metric, string> = { sec: "Duration", ...Object.fromEntries(ALL_METRICS.map((k) => [k, METRICS[k].label])) } as Record<Metric, string>;
const UNIT: Record<Metric, string> = { sec: "min", ...Object.fromEntries(ALL_METRICS.map((k) => [k, METRICS[k].unit])) } as Record<Metric, string>;

/** Your cardio over time: pick an activity and a number, see the trend, the weekly minutes and the latest entries. */
export function CardioProgress() {
  const { sessions } = useData();
  const rows = useMemo(() => sessions.filter((s) => s.kind === "timed" && s.date).flatMap((s) => (s.blocks ?? []).filter((b) => b.result).map((b) => ({ id: b.id, day: dayNum(s.date!), date: s.date!, name: b.name.trim() || "Cardio", mode: b.mode, r: b.result! }))).sort((a, b) => a.day - b.day), [sessions]);
  const names = useMemo(() => { const m = new Map<string, number>(); for (const x of rows) m.set(x.name, (m.get(x.name) ?? 0) + 1); return [...m.entries()].sort((a, b) => b[1] - a[1]); }, [rows]);
  const [pick, setPick] = useState("");
  const [metric, setMetric] = useState<Metric>("sec");
  const [range, setRange] = useState(3);
  if (!rows.length) return <section className="panel stack" style={{ padding: 16 }}><h3>Cardio</h3><p className="dim small">Nothing yet. Add a timed session on Train (treadmill, bike, rower), mark the block done and fill in the numbers. They chart here.</p></section>;

  const last = rows[rows.length - 1].day;
  const cut = range ? last - range * 30 : -Infinity;
  const inRange = rows.filter((x) => x.day >= cut);
  const chosen = pick && names.some(([n]) => n === pick) ? pick : "";
  const scope = chosen ? inRange.filter((x) => x.name === chosen) : inRange;
  const value = (x: (typeof rows)[number], m: Metric): number | null => m === "sec" ? x.r.sec / 60 : m === "speed" ? x.r.speed ?? speedOf(x.r) : x.r[m] ?? null;
  const have = (m: Metric) => scope.filter((x) => value(x, m) != null).length;
  const available = (["sec", ...ALL_METRICS] as Metric[]).filter((m) => have(m) >= 1);
  const m: Metric = available.includes(metric) ? metric : "sec";
  const pts = scope.map((x) => ({ x: x.day, y: value(x, m), label: fmtDay(x.day) })).filter((p): p is { x: number; y: number; label: string } => p.y != null);

  // weekly minutes across the chosen activity
  const weeks = new Map<number, number>();
  for (const x of scope) weeks.set(weekStart(x.day), (weeks.get(weekStart(x.day)) ?? 0) + x.r.sec / 60);
  const bars: { label: string; v: number }[] = [];
  if (scope.length) for (let w = weekStart(scope[0].day); w <= weekStart(scope[scope.length - 1].day); w += 7) bars.push({ label: fmtDay(w).slice(0, 6), v: weeks.get(w) ?? 0 });

  const totalMin = scope.reduce((a, x) => a + x.r.sec / 60, 0), totalKm = scope.reduce((a, x) => a + (x.r.km ?? 0), 0);
  const mode = modeOf(scope[scope.length - 1]?.mode);
  const ranges = [{ v: 1, label: "1M" }, { v: 3, label: "3M" }, { v: 6, label: "6M" }, { v: 12, label: "1Y" }, { v: 0, label: "All" }];
  return (
    <div className="stack-lg">
      <section className="panel stack" style={{ padding: 16 }}>
        <div className="row between wrap"><h2>{chosen || "All cardio"}</h2>{mode && chosen && <span className="pill">{mode.name}</span>}</div>
        <div className="row wrap">
          <label className="field" style={{ minWidth: 180 }}><span className="xs">Activity</span>
            <select className="input" value={chosen} onChange={(e) => setPick(e.target.value)}>
              <option value="">All cardio</option>
              {names.map(([n, c]) => <option key={n} value={n}>{n} ({c})</option>)}
            </select>
          </label>
          <Seg value={range} onChange={setRange} label="Range" options={ranges} />
        </div>
        <div className="cardio-tiles">
          <div><span className="faint xs">Sessions</span><b className="num">{scope.length}</b></div>
          <div><span className="faint xs">Time</span><b className="num">{totalMin >= 120 ? `${(totalMin / 60).toFixed(1)} h` : `${Math.round(totalMin)} min`}</b></div>
          {totalKm > 0 && <div><span className="faint xs">Distance</span><b className="num">{totalKm.toFixed(1)} km</b></div>}
          {scope.length > 0 && <div><span className="faint xs">Average session</span><b className="num">{Math.round(totalMin / scope.length)} min</b></div>}
        </div>
        <Seg value={m} onChange={setMetric} label="Number to chart" options={available.map((k) => ({ v: k, label: LABEL[k] }))} />
        {pts.length >= 2
          ? <>
            <div className="row between"><span className="faint xs">{LABEL[m]}{UNIT[m] ? ` (${UNIT[m]})` : ""}</span><span className="pill acc num">{pts[pts.length - 1].y.toFixed(m === "sec" || METRICS[m as MetricKey]?.dec === 0 ? 0 : 1)} {UNIT[m]}</span></div>
            <MultiChart series={[{ name: LABEL[m], color: "var(--accent)", unit: UNIT[m], pts }]} xKind="date" xLabel={fmtDay} />
          </>
          : <p className="dim small">{pts.length === 1 ? `One entry so far (${pts[0].y.toFixed(1)} ${UNIT[m]}). Log it again to see a trend.` : "No entries in this range."}</p>}
      </section>

      <section className="panel stack" style={{ padding: 16 }}>
        <h3>Minutes per week</h3>
        <BarChart bars={bars} unit="min" color="var(--grn)" />
      </section>

      <section className="panel stack" style={{ padding: 16 }}>
        <h3>Latest</h3>
        <table className="t"><tbody>
          {[...scope].reverse().slice(0, 10).map((x, i) => <tr key={x.id + i}><td>{x.name}<div className="faint xs">{fmtDay(x.day)}</div></td><td className="num">{resultLine(x.r)}</td></tr>)}
        </tbody></table>
      </section>
    </div>
  );
}

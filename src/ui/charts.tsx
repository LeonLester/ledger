export const COLORS = ["var(--accent)", "var(--grn)", "var(--yel)", "var(--red)", "#b36bff", "#2ec4d6"];

/** the shape of a point tells the variation apart when one line mixes several (high bar, low bar) */
export type Series = { name: string; color: string; unit: string; pts: { x: number; y: number; label: string; /** index into MARKS */ mark?: number; /** variation name for the tooltip */ tag?: string }[] };
export const MARKS = ["circle", "diamond", "square", "triangle", "cross"] as const;
/** one point marker: hollow, or filled for the latest */
export function Mark({ kind, x, y, r, color, filled, children }: { kind: number; x: number; y: number; r: number; color: string; filled: boolean; children?: React.ReactNode }) {
  const common = { fill: filled ? color : "var(--bg)", stroke: color, strokeWidth: 2 };
  const k = MARKS[kind % MARKS.length];
  if (k === "diamond") return <polygon points={`${x},${y - r * 1.3} ${x + r * 1.3},${y} ${x},${y + r * 1.3} ${x - r * 1.3},${y}`} {...common}>{children}</polygon>;
  if (k === "square") return <rect x={x - r} y={y - r} width={r * 2} height={r * 2} {...common}>{children}</rect>;
  if (k === "triangle") return <polygon points={`${x},${y - r * 1.3} ${x + r * 1.2},${y + r} ${x - r * 1.2},${y + r}`} {...common}>{children}</polygon>;
  if (k === "cross") return <path d={`M${x - r} ${y - r}L${x + r} ${y + r}M${x + r} ${y - r}L${x - r} ${y + r}`} fill="none" stroke={color} strokeWidth={filled ? 3 : 2} strokeLinecap="round">{children}</path>;
  return <circle cx={x} cy={y} r={r} {...common}>{children}</circle>;
}

export function MultiChart({ series, xKind, xLabel, height = 220 }: { series: Series[]; xKind: "date" | "session"; xLabel: (x: number) => string; height?: number }) {
  const W = 640, H = height, pad = { l: 44, r: 12, t: 12, b: 28 };
  const all = series.flatMap((s) => s.pts);
  if (all.length < 2) return <p className="dim small">Not enough sessions in this range. Pick a longer range or another lift.</p>;
  const xs = all.map((p) => p.x), ys = all.map((p) => p.y);
  const x0 = Math.min(...xs), x1 = Math.max(...xs);
  let lo = Math.min(...ys), hi = Math.max(...ys);
  const span = hi - lo || 1; lo -= span * 0.12; hi += span * 0.12;
  const X = (x: number) => pad.l + (x1 === x0 ? 0.5 : (x - x0) / (x1 - x0)) * (W - pad.l - pad.r);
  const Y = (v: number) => pad.t + (1 - (v - lo) / (hi - lo)) * (H - pad.t - pad.b);
  const yt = [0, 1, 2, 3].map((i) => lo + ((hi - lo) * (i + 0.5)) / 4);
  const nt = Math.min(5, new Set(xs).size);
  const xt = Array.from({ length: nt }, (_, i) => x0 + ((x1 - x0) * i) / Math.max(1, nt - 1));
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Chart of ${series.map((s) => s.name).join(", ")}`}>
      {yt.map((t, i) => <g key={i}><line x1={pad.l} x2={W - pad.r} y1={Y(t)} y2={Y(t)} stroke="var(--line)" /><text x={pad.l - 6} y={Y(t) + 4} textAnchor="end">{t >= 100 ? t.toFixed(0) : t.toFixed(1)}</text></g>)}
      {xt.map((t, i) => <text key={i} x={X(t)} y={H - 8} textAnchor={i === 0 ? "start" : i === nt - 1 ? "end" : "middle"}>{xLabel(Math.round(t))}</text>)}
      {series.map((s) => s.pts.length > 0 && (
        <g key={s.name}>
          <path d={s.pts.map((p, i) => `${i ? "L" : "M"}${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`).join(" ")} fill="none" stroke={s.color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
          {s.pts.map((p, i) => <Mark key={i} kind={p.mark ?? 0} x={X(p.x)} y={Y(p.y)} r={i === s.pts.length - 1 ? 5 : 3} color={s.color} filled={i === s.pts.length - 1}><title>{`${s.name}${p.tag ? `, ${p.tag}` : ""}, ${p.label}: ${p.y.toFixed(1)} ${s.unit}`}</title></Mark>)}
        </g>
      ))}
    </svg>
  );
}

/** Bars with a label under each, for totals per week. */
export function BarChart({ bars, unit, height = 160, color = "var(--accent)" }: { bars: { label: string; v: number }[]; unit?: string; height?: number; color?: string }) {
  const W = 640, H = height, pad = { l: 44, r: 12, t: 12, b: 28 };
  if (!bars.length) return <p className="dim small">Nothing to show yet.</p>;
  const hi = Math.max(...bars.map((b) => b.v)) * 1.1 || 1;
  const Y = (v: number) => pad.t + (1 - v / hi) * (H - pad.t - pad.b);
  const bw = (W - pad.l - pad.r) / bars.length;
  const every = Math.ceil(bars.length / 8);
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Bars of ${bars.length} values, highest ${Math.max(...bars.map((b) => b.v)).toFixed(0)} ${unit ?? ""}`}>
      {[0, 0.5, 1].map((t) => <g key={t}><line x1={pad.l} x2={W - pad.r} y1={Y(hi * t)} y2={Y(hi * t)} stroke="var(--line)" /><text x={pad.l - 6} y={Y(hi * t) + 4} textAnchor="end">{(hi * t).toFixed(0)}</text></g>)}
      {bars.map((b, i) => (
        <g key={i}>
          <rect x={pad.l + i * bw + bw * 0.15} width={bw * 0.7} y={Y(b.v)} height={Math.max(0, H - pad.b - Y(b.v))} rx="3" fill={color}><title>{`${b.label}: ${b.v.toFixed(0)} ${unit ?? ""}`}</title></rect>
          {i % every === 0 && <text x={pad.l + i * bw + bw / 2} y={H - 8} textAnchor="middle">{b.label}</text>}
        </g>
      ))}
    </svg>
  );
}

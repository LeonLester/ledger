export const COLORS = ["var(--accent)", "var(--grn)", "var(--yel)", "var(--red)", "#b36bff", "#2ec4d6"];

export type Series = { name: string; color: string; unit: string; pts: { x: number; y: number; label: string }[] };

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
          {s.pts.map((p, i) => <circle key={i} cx={X(p.x)} cy={Y(p.y)} r={i === s.pts.length - 1 ? 5 : 3} fill={i === s.pts.length - 1 ? s.color : "var(--bg)"} stroke={s.color} strokeWidth="2"><title>{`${s.name}, ${p.label}: ${p.y.toFixed(1)} ${s.unit}`}</title></circle>)}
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

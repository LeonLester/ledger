import { Suspense, lazy, useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from "react";
import { Check, ChevronDown, MoreVertical, X } from "lucide-react";
import { clock, parseClock } from "../lib/timed";

/** A screen part that loads on first use. Shows nothing while it loads, which suits sheets and editors that open on a tap. */
export function lazyPart<P extends object>(load: () => Promise<ComponentType<P>>) {
  const Part = lazy(() => load().then((c) => ({ default: c }))) as ComponentType<any>;
  return (p: P) => <Suspense fallback={null}><Part {...p} /></Suspense>;
}

/** A view choice that is remembered per screen, so coming back to Progress or More opens where you were. */
export function useView<T extends string>(key: string, first: T, valid: readonly T[]): [T, (v: T) => void] {
  const [v, set] = useState<T>(() => { try { const s = localStorage.getItem(`ledger.view.${key}`) as T | null; return s && valid.includes(s) ? s : first; } catch { return first; } });
  return [valid.includes(v) ? v : first, (n: T) => { set(n); try { localStorage.setItem(`ledger.view.${key}`, n); } catch { /* storage blocked */ } }];
}

/** A settings group that stays folded until you open it, with a line saying what is inside. */
export function Fold({ title, hint, open, children }: { title: string; hint?: string; open?: boolean; children: ReactNode }) {
  return (
    <details className="panel fold" open={open}>
      <summary><span><b>{title}</b>{hint && <span className="faint xs">{hint}</span>}</span><ChevronDown size={18} aria-hidden="true" /></summary>
      <div className="fold-body stack">{children}</div>
    </details>
  );
}

/** Tabs with one underline that slides to the selected tab. */
export function Tabs<T extends string>({ value, options, onChange, label }: { value: T; options: { v: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  const at = Math.max(0, options.findIndex((o) => o.v === value));
  return (
    <div className="tabs" role="tablist" aria-label={label} style={{ "--n": options.length, "--i": at } as React.CSSProperties}>
      {options.map((o) => <button key={o.v} role="tab" aria-selected={o.v === value} onClick={() => onChange(o.v)}>{o.label}</button>)}
      <span className="tabs-ink" aria-hidden="true" />
    </div>
  );
}

/** A three-dot menu of actions, for the ones that do not need a button of their own. */
export function ActionMenu({ label, items }: { label: string; items: { label: string; icon?: ReactNode; danger?: boolean; onClick: () => void }[] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", down); document.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", down); document.removeEventListener("keydown", key); };
  }, [open]);
  return (
    <div className="menu-wrap" ref={ref}>
      <button className="btn icon" aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}><MoreVertical size={18} /></button>
      {open && (
        <div className="menu menu-actions" role="menu" aria-label={label}>
          {items.map((it) => <button key={it.label} role="menuitem" className={`menu-item ${it.danger ? "danger" : ""}`} onClick={() => { setOpen(false); it.onClick(); }}><span className="menu-check">{it.icon}</span><span>{it.label}</span></button>)}
        </div>
      )}
    </div>
  );
}

/** how a rating reads: the picked option takes this plate colour (blue is low or easy, green is right, yellow is a warning, red is too much) */
export type Tone = "blu" | "grn" | "yel" | "red";
export function Seg<T extends string | number>({ value, options, onChange, full, accent, label, tone }: { value: T; options: { v: T; label: string }[]; onChange: (v: T) => void; full?: boolean; accent?: boolean; label?: string; tone?: (v: T) => Tone | undefined }) {
  return (
    <div className={`seg ${full ? "full" : ""} ${accent ? "accent" : ""}`} role="group" aria-label={label}>
      {options.map((o) => <button key={String(o.v)} className={tone && o.v === value && tone(o.v) ? `t-${tone(o.v)}` : undefined} aria-pressed={o.v === value} onClick={() => onChange(o.v)}>{o.label}</button>)}
    </div>
  );
}

/** Arrow keys inside a sheet: from the search box (input marked data-nav) down through the list rows (.sess-row) and back up.
 *  Enter in the search box picks the first row, so typing a few letters and pressing Enter is enough. */
function listKeys(e: React.KeyboardEvent<HTMLElement>) {
  const t = e.target as HTMLElement;
  const isSearch = t instanceof HTMLInputElement && t.hasAttribute("data-nav");
  const isRow = t.classList.contains("sess-row");
  if (!isSearch && !isRow) return;
  const items = [...e.currentTarget.querySelectorAll<HTMLElement>("input[data-nav], .sess-row")].filter((el) => !(el as HTMLButtonElement).disabled);
  const at = items.indexOf(t);
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    if (at < 0) return;
    e.preventDefault();
    const next = items[Math.max(0, Math.min(items.length - 1, at + (e.key === "ArrowDown" ? 1 : -1)))];
    next.focus(); next.scrollIntoView({ block: "nearest" });
  } else if (e.key === "Enter" && isSearch) {
    const first = items.find((el) => el !== t);
    if (first) { e.preventDefault(); first.click(); }
  }
}

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  // follow the visible area, so an open keyboard shrinks the sheet instead of covering it
  const [vv, setVv] = useState<{ h: number; top: number } | null>(null);
  useEffect(() => {
    const v = window.visualViewport; if (!v) return;
    const f = () => setVv({ h: v.height, top: v.offsetTop });
    f(); v.addEventListener("resize", f); v.addEventListener("scroll", f);
    return () => { v.removeEventListener("resize", f); v.removeEventListener("scroll", f); };
  }, []);
  /** callers pass a new onClose on every render, and a screen with a running clock renders every second: keep the latest in a ref so the sheet does not re-run its setup (and steal focus from the field you are typing in) each time */
  const closeRef = useRef(onClose); closeRef.current = onClose;
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && closeRef.current();
    window.addEventListener("keydown", k);
    if (!ref.current?.contains(document.activeElement)) ref.current?.focus();
    return () => window.removeEventListener("keydown", k);
  }, []);
  return (
    <div className="scrim" style={vv ? { top: vv.top, height: vv.h, bottom: "auto" } : undefined} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet stack" style={vv ? { maxHeight: vv.h * 0.92 } : undefined} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref} onKeyDown={listKeys}>
        <div className="row between"><h2>{title}</h2><button className="btn ghost icon sm" onClick={onClose} aria-label="Close"><X size={20} /></button></div>
        {children}
      </div>
    </div>
  );
}

export function LineChart({ points, unit, height = 180, color = "var(--accent)" }: { points: { x: number; y: number; label?: string }[]; unit?: string; height?: number; color?: string }) {
  const W = 640, H = height, pad = { l: 40, r: 10, t: 12, b: 24 };
  if (points.length < 2) return <p className="dim small">Log this lift in two sessions to see a trend.</p>;
  const ys = points.map((p) => p.y);
  let lo = Math.min(...ys), hi = Math.max(...ys);
  const span = hi - lo || 1; lo -= span * 0.15; hi += span * 0.15;
  const X = (i: number) => pad.l + (i / (points.length - 1)) * (W - pad.l - pad.r);
  const Y = (v: number) => pad.t + (1 - (v - lo) / (hi - lo)) * (H - pad.t - pad.b);
  const d = points.map((p, i) => `${i ? "L" : "M"}${X(i).toFixed(1)},${Y(p.y).toFixed(1)}`).join(" ");
  const ticks = [lo + (hi - lo) * 0.15, (lo + hi) / 2, hi - (hi - lo) * 0.15];
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Trend from ${points[0].y.toFixed(0)} to ${points[points.length - 1].y.toFixed(0)} ${unit ?? ""}`}>
      {ticks.map((t, i) => <g key={i}><line x1={pad.l} x2={W - pad.r} y1={Y(t)} y2={Y(t)} stroke="var(--line)" /><text x={pad.l - 6} y={Y(t) + 4} textAnchor="end">{t.toFixed(0)}</text></g>)}
      <path d={d} fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      {points.map((p, i) => <circle key={i} cx={X(i)} cy={Y(p.y)} r={i === points.length - 1 ? 5 : 3} fill={i === points.length - 1 ? color : "var(--bg)"} stroke={color} strokeWidth="2"><title>{`${p.label ?? ""} ${p.y.toFixed(1)} ${unit ?? ""}`}</title></circle>)}
      {points.filter((_, i) => i === 0 || i === points.length - 1 || i === Math.floor(points.length / 2)).map((p) => <text key={p.x} x={X(points.indexOf(p))} y={H - 6} textAnchor="middle">{p.label}</text>)}
    </svg>
  );
}

/** Whole-number box that keeps your typing until you leave it, so 12 can be typed digit by digit and the box can be emptied.
 *  Commits as you type whenever the number is in range; on leaving, out-of-range values are clamped and an empty box becomes null (or the old value when empty is not allowed). */
export function IntBox({ value, min, max, empty, label, onCommit, className = "input num", style }: { value: number | null; min: number; max: number; empty?: boolean; label: string; onCommit: (n: number | null) => void; className?: string; style?: React.CSSProperties }) {
  const [t, setT] = useState(value == null ? "" : String(value));
  useEffect(() => { setT(value == null ? "" : String(value)); }, [value]);
  return <input className={className} style={style} inputMode="numeric" aria-label={label} value={t}
    onChange={(e) => { const v = e.target.value.replace(/\D/g, "").slice(0, 3); setT(v); if (v === "") { if (empty) onCommit(null); return; } const n = parseInt(v, 10); if (n >= min && n <= max) onCommit(n); }}
    onBlur={() => { if (t === "") { if (!empty) setT(String(value ?? min)); return; } const c = Math.max(min, Math.min(max, parseInt(t, 10))); setT(String(c)); onCommit(c); }} />;
}

/** Decimal box with the same typing behaviour: "17." and "17.5" can be typed. Empty is allowed when `empty` is set, otherwise leaving it empty restores the old value. */
export function DecBox({ value, min, max, empty, label, onCommit, className = "input num", style }: { value: number | null; min: number; max: number; empty?: boolean; label: string; onCommit: (n: number | null) => void; className?: string; style?: React.CSSProperties }) {
  const [t, setT] = useState(value == null ? "" : String(value));
  useEffect(() => { if ((t === "" ? null : Number(t.replace(",", "."))) !== value) setT(value == null ? "" : String(value)); /* eslint-disable-next-line */ }, [value]);
  return <input className={className} style={style} inputMode="decimal" aria-label={label} value={t}
    onChange={(e) => { const v = e.target.value; if (!/^\d*[.,]?\d*$/.test(v)) return; setT(v); if (v === "") { if (empty) onCommit(null); return; } const n = Number(v.replace(",", ".")); if (Number.isFinite(n) && n >= min && n <= max) onCommit(n); }}
    onBlur={() => { if (t === "" || !Number.isFinite(Number(t.replace(",", ".")))) { if (!empty) setT(String(value ?? min)); return; } const c = Math.max(min, Math.min(max, Number(t.replace(",", ".")))); setT(String(c)); onCommit(c); }} />;
}

export const MODE_NAMES: Record<string, string> = { sheet: "Sheet only", feedback: "Sheet + feedback", auto: "Auto" };
const MODES = [
  { v: "sheet", name: "Sheet only", text: "Follows your plan exactly. No ratings and no set changes." },
  { v: "feedback", name: "Sheet + feedback", text: "After a session you rate pump and workload, then soreness next time. The app suggests set changes and you approve each one." },
  { v: "auto", name: "Auto", text: "The same ratings, but the changes are applied for you, capped at each muscle's volume ceiling (MRV)." },
] as const;

/** A three-dot menu that explains the progression modes and lets you pick one. It floats over the page, so it takes no vertical space. */
export function ModeMenu({ value, onChange }: { value: string; onChange: (v: "sheet" | "feedback" | "auto") => void }) {
  const [open, setOpen] = useState(false);
  const [up, setUp] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const r = ref.current?.getBoundingClientRect();
    if (r) setUp(window.innerHeight - r.bottom < 340 && r.top > 340);
    const down = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", down); document.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", down); document.removeEventListener("keydown", key); };
  }, [open]);
  return (
    <div className="menu-wrap" ref={ref}>
      <button className="btn ghost icon sm" aria-label="About the progression modes" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}><MoreVertical size={18} /></button>
      {open && (
        <div className={`menu ${up ? "up" : ""}`} role="menu" aria-label="Progression modes">
          {MODES.map((m) => (
            <button key={m.v} role="menuitemradio" aria-checked={value === m.v} className="menu-item" onClick={() => { onChange(m.v); setOpen(false); }}>
              <span className="menu-check">{value === m.v ? <Check size={16} /> : null}</span>
              <span><b>{m.name}</b><span className="menu-text">{m.text}</span></span>
            </button>
          ))}
          <p className="faint xs menu-foot">Modes change sets only, never the weights you are asked to lift.</p>
        </div>
      )}
    </div>
  );
}

/** A time typed as 90, 1:30 or 2m. Shows the clock form and keeps the old value when the text is not a time. */
export function TimeBox({ label, value, onCommit, min = 0 }: { label: string; value: number; onCommit: (s: number) => void; min?: number }) {
  const [t, setT] = useState(clock(value));
  useEffect(() => setT(clock(value)), [value]);
  return <input className="input num" inputMode="numeric" aria-label={label} value={t} onChange={(e) => setT(e.target.value)} onFocus={(e) => e.target.select()}
    onBlur={() => { const s = parseClock(t); if (s != null && s >= min && s <= 6 * 3600) onCommit(s); else setT(clock(value)); }} />;
}

/** A text field with a solid suggestion list you can walk with the arrow keys. Enter or Tab-less click picks one, Escape closes the list.
 *  The native datalist popup renders see-through on Android, so this draws its own. `onPick` gets every typed character too. */
export function Combo({ names, value, onPick, placeholder, label, max = 8, className = "input" }: { names: string[]; value: string; onPick: (v: string) => void; placeholder?: string; label: string; max?: number; className?: string }) {
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(-1);
  const id = useRef(`cb${Math.random().toString(36).slice(2, 8)}`).current;
  const q = value.trim().toLowerCase();
  const hits = useMemo(() => (open ? names.filter((n) => n.toLowerCase() !== q && (!q || n.toLowerCase().includes(q))).slice(0, max) : []), [open, names, q, max]);
  useEffect(() => { setAt(-1); }, [q, open]);
  const choose = (n: string) => { onPick(n); setOpen(false); };
  return (
    <div style={{ position: "relative", flex: 1, minWidth: 0 }}>
      <input className={className} placeholder={placeholder} aria-label={label} autoComplete="off" role="combobox" aria-expanded={hits.length > 0} aria-controls={`${id}-l`} aria-autocomplete="list" aria-activedescendant={at >= 0 ? `${id}-${at}` : undefined}
        value={value} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)} onChange={(e) => { setOpen(true); onPick(e.target.value); }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); if (!open) setOpen(true); else if (hits.length) setAt((a) => (a + 1) % hits.length); }
          else if (e.key === "ArrowUp") { e.preventDefault(); if (hits.length) setAt((a) => (a <= 0 ? hits.length - 1 : a - 1)); }
          else if (e.key === "Enter" && at >= 0 && hits[at]) { e.preventDefault(); choose(hits[at]); }
          else if (e.key === "Escape" && hits.length) { e.preventDefault(); e.stopPropagation(); setOpen(false); }
        }} />
      {hits.length > 0 && (
        <ul id={`${id}-l`} role="listbox" style={{ position: "absolute", left: 0, right: 0, top: "calc(100% + 4px)", zIndex: 30, margin: 0, padding: 4, listStyle: "none", background: "var(--s2)", border: "1px solid var(--line-strong)", borderRadius: "var(--rc)", boxShadow: "0 8px 24px rgba(0,0,0,.28)", maxHeight: 280, overflowY: "auto" }}>
          {hits.map((n, i) => (
            <li key={n} id={`${id}-${i}`} role="option" aria-selected={i === at} ref={i === at ? (el) => el?.scrollIntoView({ block: "nearest" }) : undefined}
              style={{ padding: "12px 8px", borderRadius: 3, cursor: "pointer", background: i === at ? "var(--s3, rgba(127,127,127,.22))" : undefined }} onPointerDown={(e) => { e.preventDefault(); choose(n); }}>{n}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

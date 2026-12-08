import { useCallback, useEffect, useRef, useState } from "react";
import { Maximize, ZoomIn, ZoomOut } from "lucide-react";
import type { Circle } from "../lib/detect";

export type PickSource = HTMLVideoElement | HTMLCanvasElement;
/** A mark on the frame. Coordinates are in the logical frame size passed as `w` and `h`. */
export interface Mark { id: string; kind: "point" | "circle"; x: number; y: number; r?: number; color: string; label?: string; /** not placed yet: nothing is drawn, but a tap places it */ empty?: boolean }
/** A line drawn on the frame, in frame coordinates */
export interface Line { pts: number[][]; color: string; width?: number }
export interface PickValue { x: number; y: number; r?: number }

interface Props {
  source: PickSource | null;
  /** change this after the source shows a new frame */
  version: number;
  w: number; h: number;
  marks: Mark[];
  lines?: Line[];
  /** the mark being placed or adjusted. A tap moves it, a drag on its handles moves or resizes it */
  active: string | null;
  onChange: (id: string, v: PickValue) => void;
  /** other circles found by the detector, drawn faint. Tap one to take it. */
  candidates?: Circle[];
  onCandidate?: (c: Circle) => void;
  /** move the view to this spot when `key` changes */
  focus?: { x: number; y: number; zoom: number; key: string | number } | null;
  label: string;
}

interface View { s: number; tx: number; ty: number }
const MAXZ = 14, HIT = 30, TAP_PX = 8;
const nativeSize = (s: PickSource) => (s instanceof HTMLVideoElement ? { w: s.videoWidth, h: s.videoHeight } : { w: s.width, h: s.height });

/**
 * A frame you can zoom and pan, with marks you place by tapping and fine tune by dragging. Pinch or wheel to zoom, drag the
 * background to pan. A circle has a centre handle and an edge handle. While a handle moves, a magnifier shows the spot under your finger.
 * The arrow keys nudge the active mark by one pixel of the frame, five with Shift.
 */
export function PointPicker(props: Props) {
  const { w, h, label } = props;
  const P = useRef(props); P.current = props;
  const wrap = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const view = useRef<View>({ s: 1, tx: 0, ty: 0 });
  const [css, setCss] = useState({ w: 0, h: 0 });
  const [zoom, setZoom] = useState(1);
  const drag = useRef<null | { kind: "pan" | "pinch" | "handle"; handle?: "c" | "e"; id: number; x0: number; y0: number; t0: number; moved: boolean; v0?: View; d0?: number; m0?: [number, number] }>(null);
  const pointers = useRef(new Map<number, [number, number]>());
  const loupe = useRef<null | { x: number; y: number; sx: number }>(null);
  const raf = useRef(0);

  const fit = useCallback(() => (css.w ? css.w / w : 1), [css.w, w]);
  const clamp = useCallback((v: View): View => {
    const k = fit(), iw = w * k * v.s, ih = h * k * v.s;
    const tx = iw <= css.w ? (css.w - iw) / 2 : Math.min(0, Math.max(css.w - iw, v.tx));
    const ty = ih <= css.h ? (css.h - ih) / 2 : Math.min(0, Math.max(css.h - ih, v.ty));
    return { s: v.s, tx, ty };
  }, [css, fit, w, h]);
  const toLogical = (sx: number, sy: number): [number, number] => { const v = view.current, K = fit() * v.s; return [(sx - v.tx) / K, (sy - v.ty) / K]; };
  const toScreen = (x: number, y: number): [number, number] => { const v = view.current, K = fit() * v.s; return [x * K + v.tx, y * K + v.ty]; };

  // size follows the container
  useEffect(() => {
    const el = wrap.current; if (!el) return;
    const ro = new ResizeObserver(() => { const cw = el.clientWidth; setCss({ w: cw, h: Math.round((cw * h) / w) }); });
    ro.observe(el); const cw = el.clientWidth; setCss({ w: cw, h: Math.round((cw * h) / w) });
    return () => ro.disconnect();
  }, [w, h]);

  const draw = useCallback(() => {
    const c = cv.current, p = P.current; if (!c || !css.w || !p.source) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    if (c.width !== Math.round(css.w * dpr) || c.height !== Math.round(css.h * dpr)) { c.width = Math.round(css.w * dpr); c.height = Math.round(css.h * dpr); }
    const g = c.getContext("2d")!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = "#000"; g.fillRect(0, 0, css.w, css.h);
    const v = view.current, K = fit() * v.s;
    const nat = nativeSize(p.source); if (!nat.w) return;
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high";
    g.drawImage(p.source, 0, 0, nat.w, nat.h, v.tx, v.ty, w * K, h * K);
    paintMarks(g, p, K, v.tx, v.ty, true);
    const l = loupe.current;
    if (l) {
      const R = 52, cx = l.sx < css.w / 2 ? css.w - R - 10 : R + 10, cy = R + 10, K3 = Math.max(K, fit()) * 3.5;
      g.save(); g.beginPath(); g.arc(cx, cy, R, 0, 7); g.clip();
      g.fillStyle = "#000"; g.fillRect(cx - R, cy - R, 2 * R, 2 * R);
      const ox = cx - l.x * K3, oy = cy - l.y * K3;
      g.drawImage(p.source, 0, 0, nat.w, nat.h, ox, oy, w * K3, h * K3);
      paintMarks(g, p, K3, ox, oy, false);
      g.strokeStyle = "rgba(255,255,255,.85)"; g.lineWidth = 1; g.beginPath(); g.moveTo(cx - 9, cy); g.lineTo(cx + 9, cy); g.moveTo(cx, cy - 9); g.lineTo(cx, cy + 9); g.stroke();
      g.restore();
      g.strokeStyle = "#fff"; g.lineWidth = 2.5; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.stroke();
    }
  }, [css, fit, w, h]);

  const redraw = useCallback(() => { cancelAnimationFrame(raf.current); raf.current = requestAnimationFrame(draw); }, [draw]);
  useEffect(() => { view.current = clamp(view.current); redraw(); }, [css, props.version, props.marks, props.lines, props.active, props.candidates, props.source, clamp, redraw]);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  const setView = (v: View) => { view.current = clamp(v); setZoom(view.current.s); redraw(); };
  const zoomAt = (sx: number, sy: number, f: number) => {
    const v = view.current, s = Math.min(MAXZ, Math.max(1, v.s * f)), k = s / v.s;
    setView({ s, tx: sx - (sx - v.tx) * k, ty: sy - (sy - v.ty) * k });
  };
  /** zoom in on the mark being placed, or on the middle of the view when there is none yet */
  const zoomIn = () => {
    const m = activeMark(), s = Math.min(MAXZ, view.current.s * 1.6);
    if (m && !m.empty) centreOn(m.x, m.y, s); else zoomAt(css.w / 2, css.h / 2, 1.6);
  };
  const centreOn = (x: number, y: number, s: number) => { const K = fit() * s; setView({ s, tx: css.w / 2 - x * K, ty: css.h / 2 - y * K }); };

  useEffect(() => {
    const f = props.focus; if (!f || !css.w) return;
    centreOn(f.x, f.y, Math.min(MAXZ, Math.max(1, f.zoom)));
    /* eslint-disable-next-line */
  }, [props.focus?.key, css.w]);

  // wheel needs a non-passive listener to stop the page scrolling
  useEffect(() => {
    const c = cv.current; if (!c) return;
    const on = (e: WheelEvent) => { e.preventDefault(); const b = c.getBoundingClientRect(); zoomAt(e.clientX - b.left, e.clientY - b.top, Math.exp(-e.deltaY * 0.0022)); };
    c.addEventListener("wheel", on, { passive: false });
    return () => c.removeEventListener("wheel", on);
    /* eslint-disable-next-line */
  }, [css, props.source]);

  const local = (e: React.PointerEvent): [number, number] => { const b = cv.current!.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  const activeMark = () => P.current.marks.find((m) => m.id === P.current.active) ?? null;
  const handleAt = (sx: number, sy: number): "c" | "e" | null => {
    const m = activeMark(); if (!m || m.empty) return null;
    const [cx, cy] = toScreen(m.x, m.y);
    if (m.kind === "circle" && m.r) {
      const K = fit() * view.current.s, ex = cx + m.r * K * Math.SQRT1_2, ey = cy - m.r * K * Math.SQRT1_2;
      const de = Math.hypot(sx - ex, sy - ey), dc = Math.hypot(sx - cx, sy - cy);
      if (de < HIT && de <= dc) return "e";
      if (dc < HIT) return "c";
      return null;
    }
    return Math.hypot(sx - cx, sy - cy) < HIT ? "c" : null;
  };
  const place = (id: string, lx: number, ly: number, kind: "c" | "e") => {
    const m = P.current.marks.find((q) => q.id === id); if (!m) return;
    const x = Math.min(w, Math.max(0, lx)), y = Math.min(h, Math.max(0, ly));
    if (m.kind === "point" || kind === "c" || m.empty) P.current.onChange(id, { x, y, r: m.r });
    else {
      // the edge handle sits at 45 degrees up and right of the centre, so r is the distance to it
      P.current.onChange(id, { x: m.x, y: m.y, r: Math.max(4, Math.hypot(x - m.x, y - m.y)) });
    }
  };

  const down = (e: React.PointerEvent<HTMLCanvasElement>) => {
    try { cv.current!.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
    const [sx, sy] = local(e); pointers.current.set(e.pointerId, [sx, sy]);
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      drag.current = { kind: "pinch", id: e.pointerId, x0: sx, y0: sy, t0: performance.now(), moved: true, v0: { ...view.current }, d0: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, m0: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] };
      loupe.current = null; redraw(); return;
    }
    const hd = handleAt(sx, sy);
    drag.current = { kind: hd ? "handle" : "pan", handle: hd ?? undefined, id: e.pointerId, x0: sx, y0: sy, t0: performance.now(), moved: false, v0: { ...view.current } };
    if (hd) { const m = activeMark()!; loupe.current = { x: hd === "e" && m.r ? m.x + m.r * Math.SQRT1_2 : m.x, y: hd === "e" && m.r ? m.y - m.r * Math.SQRT1_2 : m.y, sx }; redraw(); }
  };
  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const d = drag.current; if (!d || !pointers.current.has(e.pointerId)) return;
    const [sx, sy] = local(e); pointers.current.set(e.pointerId, [sx, sy]);
    if (d.kind === "pinch" && pointers.current.size >= 2) {
      const [a, b] = [...pointers.current.values()];
      const dist = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, mid: [number, number] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const v0 = d.v0!, s = Math.min(MAXZ, Math.max(1, v0.s * (dist / d.d0!))), k = s / v0.s;
      setView({ s, tx: mid[0] - (d.m0![0] - v0.tx) * k, ty: mid[1] - (d.m0![1] - v0.ty) * k });
      return;
    }
    if (e.pointerId !== d.id) return;
    if (Math.hypot(sx - d.x0, sy - d.y0) > TAP_PX) d.moved = true;
    if (d.kind === "handle") {
      const [lx, ly] = toLogical(sx, sy), id = P.current.active!;
      place(id, lx, ly, d.handle!);
      loupe.current = { x: Math.min(w, Math.max(0, lx)), y: Math.min(h, Math.max(0, ly)), sx };
    } else if (d.kind === "pan" && d.moved) {
      const v0 = d.v0!; setView({ s: v0.s, tx: v0.tx + sx - d.x0, ty: v0.ty + sy - d.y0 });
    }
  };
  const up = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const d = drag.current; const [sx, sy] = local(e);
    pointers.current.delete(e.pointerId);
    if (d && d.kind === "pinch") { if (pointers.current.size < 2) drag.current = null; return; }
    drag.current = null; loupe.current = null;
    if (d && d.kind === "pan" && !d.moved && performance.now() - d.t0 < 600) {
      const [lx, ly] = toLogical(sx, sy);
      const hit = P.current.candidates?.find((c) => Math.hypot(c.x - lx, c.y - ly) < c.r);
      const act = activeMark();
      if (hit && act?.kind === "circle" && P.current.onCandidate && !(Math.hypot(act.x - lx, act.y - ly) < (act.r ?? 0) * 0.5)) P.current.onCandidate(hit);
      else if (P.current.active) place(P.current.active, lx, ly, "c");
    }
    redraw();
  };
  const cancel = (e: React.PointerEvent) => { pointers.current.delete(e.pointerId); if (pointers.current.size < 2 && drag.current?.kind === "pinch") drag.current = null; if (!pointers.current.size) { drag.current = null; loupe.current = null; redraw(); } };

  const key = (e: React.KeyboardEvent) => {
    const m = activeMark(); if (!m || m.empty) return;
    const step = e.shiftKey ? 5 : 1;
    const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0, dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
    if (e.key === "+" || e.key === "=") { zoomAt(css.w / 2, css.h / 2, 1.5); e.preventDefault(); return; }
    if (e.key === "-") { zoomAt(css.w / 2, css.h / 2, 1 / 1.5); e.preventDefault(); return; }
    if (!dx && !dy) return;
    e.preventDefault();
    if (e.altKey && m.kind === "circle" && m.r) P.current.onChange(m.id, { x: m.x, y: m.y, r: Math.max(4, m.r + dx - dy) });
    else P.current.onChange(m.id, { x: m.x + dx, y: m.y + dy, r: m.r });
  };

  return (
    <div className="picker" ref={wrap}>
      <canvas ref={cv} style={{ width: css.w || "100%", height: css.h || undefined, aspectRatio: `${w} / ${h}` }} tabIndex={0} role="img" aria-label={`${label} Pinch or use the zoom buttons to zoom, drag to move the view. Arrow keys nudge the mark.`}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel} onKeyDown={key} />
      <div className="picker-zoom" role="group" aria-label="Zoom">
        <button type="button" className="btn icon" aria-label="Zoom in" onClick={zoomIn}><ZoomIn size={20} /></button>
        <button type="button" className="btn icon" aria-label="Zoom out" onClick={() => zoomAt(css.w / 2, css.h / 2, 1 / 1.6)}><ZoomOut size={20} /></button>
        <button type="button" className="btn icon" aria-label="Show the whole frame" onClick={() => setView({ s: 1, tx: 0, ty: 0 })} disabled={zoom <= 1.001}><Maximize size={18} /></button>
      </div>
      {zoom > 1.01 && <div className="picker-badge" aria-hidden="true">{zoom.toFixed(1)}x</div>}
    </div>
  );
}

/** Draws every mark and the handles of the active one. K is screen pixels per frame pixel, (ox, oy) where the frame's corner lands. */
function paintMarks(g: CanvasRenderingContext2D, p: Props, K: number, ox: number, oy: number, handles: boolean) {
  const X = (x: number) => ox + x * K, Y = (y: number) => oy + y * K;
  const stroke = (draw: () => void, color: string, wd: number, dash: number[] = []) => {
    g.setLineDash(dash); g.lineWidth = wd + 2.5; g.strokeStyle = "rgba(0,0,0,.65)"; draw(); g.lineWidth = wd; g.strokeStyle = color; draw(); g.setLineDash([]);
  };
  p.candidates?.forEach((c, i) => {
    if (p.marks.some((m) => m.kind === "circle" && Math.hypot(m.x - c.x, m.y - c.y) < c.r * 0.15 && Math.abs((m.r ?? 0) - c.r) < c.r * 0.15)) return;
    stroke(() => { g.beginPath(); g.arc(X(c.x), Y(c.y), c.r * K, 0, 7); g.stroke(); }, "rgba(255,255,255,.75)", 1.5, [6, 5]);
    if (handles) { g.fillStyle = "rgba(255,255,255,.9)"; g.font = "600 12px system-ui, sans-serif"; g.textAlign = "center"; g.fillText(String(i + 1), X(c.x), Y(c.y) + 4); }
  });
  for (const l of p.lines ?? []) {
    if (l.pts.length < 2) continue;
    stroke(() => { g.beginPath(); l.pts.forEach((q, i) => (i ? g.lineTo(X(q[0]), Y(q[1])) : g.moveTo(X(q[0]), Y(q[1])))); g.stroke(); }, l.color, l.width ?? 2.5);
  }
  for (const m of p.marks) {
    if (m.empty) continue;
    const act = m.id === p.active, x = X(m.x), y = Y(m.y);
    if (m.kind === "circle" && m.r) {
      stroke(() => { g.beginPath(); g.arc(x, y, m.r! * K, 0, 7); g.stroke(); }, m.color, act ? 2.5 : 2);
      stroke(() => { g.beginPath(); g.moveTo(x - 9, y); g.lineTo(x + 9, y); g.moveTo(x, y - 9); g.lineTo(x, y + 9); g.stroke(); }, m.color, 2);
    } else {
      stroke(() => { g.beginPath(); g.arc(x, y, 8, 0, 7); g.moveTo(x - 15, y); g.lineTo(x - 4, y); g.moveTo(x + 4, y); g.lineTo(x + 15, y); g.moveTo(x, y - 15); g.lineTo(x, y - 4); g.moveTo(x, y + 4); g.lineTo(x, y + 15); g.stroke(); }, m.color, 2);
    }
    if (m.label && handles) {
      g.font = "600 12px system-ui, sans-serif"; g.textAlign = "left";
      const tw = g.measureText(m.label).width, ring = m.kind === "circle" && m.r;
      const tx = ring ? x - tw / 2 : x + 14, ty = ring ? Math.max(16, y - m.r! * K - 8) : y - 12;
      g.fillStyle = "rgba(0,0,0,.7)"; g.fillRect(tx - 4, ty - 12, tw + 8, 18); g.fillStyle = "#fff"; g.fillText(m.label, tx, ty + 1);
    }
    if (act && handles) {
      const dot = (hx: number, hy: number) => { g.fillStyle = "rgba(255,255,255,.18)"; g.beginPath(); g.arc(hx, hy, 20, 0, 7); g.fill(); g.fillStyle = m.color; g.strokeStyle = "#fff"; g.lineWidth = 2; g.beginPath(); g.arc(hx, hy, 8, 0, 7); g.fill(); g.stroke(); };
      if (m.kind === "circle" && m.r) { dot(x, y); dot(x + m.r * K * Math.SQRT1_2, y - m.r * K * Math.SQRT1_2); } else dot(x, y);
    }
  }
}

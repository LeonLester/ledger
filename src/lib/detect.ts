import type { Gray } from "./barpath";

export interface Circle { x: number; y: number; r: number; /** 0..1, share of the rim that has an edge on it */ score: number }

/**
 * Finds round plates in one grayscale frame. Two-stage Hough transform on the image gradient:
 *  1. every strong edge pixel votes along its gradient line (both ways) for where a centre could be;
 *  2. around each vote peak, the edge pixels that face the centre are binned by distance, and the radius is the outermost
 *     ring that has a good share of its circumference covered. A plate has a rim, a hub and often a rubber ring, and the rim is
 *     the 45 cm that sets the scale.
 * Returns the best candidates first. A frame with no clear circle gives an empty list.
 */
export function detectPlates(f: Gray, o: { minR?: number; maxR?: number; max?: number } = {}): Circle[] {
  const { w, h, d } = f;
  const minR = Math.max(6, Math.round(o.minR ?? Math.min(w, h) * 0.04));
  const maxR = Math.min(Math.round(o.maxR ?? Math.min(w, h) * 0.46), Math.floor(Math.min(w, h) / 2));
  if (maxR <= minR + 2) return [];

  // Sobel gradient. gx, gy kept for the edge pixels only.
  const mag = new Float32Array(w * h), gxs = new Float32Array(w * h), gys = new Float32Array(w * h);
  const hist = new Uint32Array(1500);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    const gx = d[i - w + 1] + 2 * d[i + 1] + d[i + w + 1] - d[i - w - 1] - 2 * d[i - 1] - d[i + w - 1];
    const gy = d[i + w - 1] + 2 * d[i + w] + d[i + w + 1] - d[i - w - 1] - 2 * d[i - w] - d[i - w + 1];
    const m = Math.hypot(gx, gy);
    mag[i] = m; gxs[i] = gx; gys[i] = gy; hist[Math.min(1499, m | 0)]++;
  }
  // keep roughly the strongest 8 percent of pixels, but never noise
  let cut = 0, seen = 0; const want = w * h * 0.08;
  for (let b = 1499; b >= 0; b--) { seen += hist[b]; if (seen >= want) { cut = b; break; } }
  cut = Math.max(cut, 80);
  const edges: number[] = [];
  for (let i = 0; i < mag.length; i++) if (mag[i] >= cut) edges.push(i);
  if (edges.length < 40) return [];

  // stage 1: centre votes
  const acc = new Float32Array(w * h);
  for (const i of edges) {
    const m = mag[i], ux = gxs[i] / m, uy = gys[i] / m, x = i % w, y = (i / w) | 0;
    for (let s = -1; s <= 1; s += 2) {
      for (let r = minR; r <= maxR; r++) {
        const cx = Math.round(x + s * ux * r), cy = Math.round(y + s * uy * r);
        if (cx < 0 || cy < 0 || cx >= w || cy >= h) break;
        acc[cy * w + cx] += 1;
      }
    }
  }
  // smooth 5x5 so a centre that is a pixel off still collects its votes
  const sm = new Float32Array(w * h);
  for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
    let s = 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) s += acc[(y + dy) * w + x + dx];
    sm[y * w + x] = s;
  }
  // peaks
  const peaks: { x: number; y: number; v: number }[] = [];
  let top = 0; for (let i = 0; i < sm.length; i++) if (sm[i] > top) top = sm[i];
  if (top <= 0) return [];
  for (let y = 3; y < h - 3; y++) for (let x = 3; x < w - 3; x++) {
    const v = sm[y * w + x];
    if (v < top * 0.12) continue;
    let isMax = true;
    for (let dy = -3; dy <= 3 && isMax; dy++) for (let dx = -3; dx <= 3; dx++) if ((dx || dy) && sm[(y + dy) * w + x + dx] > v) { isMax = false; break; }
    if (isMax) peaks.push({ x, y, v });
  }
  peaks.sort((a, b) => b.v - a.v);

  // stage 2: radius from the edge pixels that face each centre
  const out: Circle[] = [];
  for (const p of peaks.slice(0, 24)) {
    const bins = new Float32Array(maxR + 2);
    for (const i of edges) {
      const x = i % w, y = (i / w) | 0, dx = x - p.x, dy = y - p.y, r = Math.hypot(dx, dy);
      if (r < minR || r > maxR) continue;
      const m = mag[i], cos = Math.abs((gxs[i] * dx + gys[i] * dy) / (m * r));
      if (cos > 0.85) bins[Math.round(r)] += 1;
    }
    // support of a ring = edge pixels within one pixel of that radius, as a share of the circumference
    const frac = (r: number) => (bins[r - 1] + bins[r] + bins[r + 1]) / (2 * Math.PI * r);
    let best = 0;
    for (let r = minR + 1; r < maxR; r++) best = Math.max(best, frac(r));
    if (best < 0.22) continue;
    let r0 = 0;
    for (let r = maxR - 1; r > minR; r--) if (frac(r) >= Math.max(0.22, best * 0.7) && frac(r) >= frac(r - 1) && frac(r) >= frac(r + 1)) { r0 = r; break; }
    if (!r0) continue;
    // refine: least squares circle through the edge pixels on the ring, twice, so a ring that is only partly there still lands on its centre
    let cx = p.x, cy = p.y, rr = r0;
    for (let pass = 0; pass < 2; pass++) {
      const pts: number[][] = [];
      for (const i of edges) {
        const x = i % w, y = (i / w) | 0, dx = x - cx, dy = y - cy, r = Math.hypot(dx, dy);
        if (Math.abs(r - rr) > 3 || r < 1) continue;
        if (Math.abs((gxs[i] * dx + gys[i] * dy) / (mag[i] * r)) < 0.8) continue;
        pts.push([x, y]);
      }
      const fit = pts.length >= 12 ? fitCircle(pts) : null;
      if (!fit || Math.hypot(fit.x - cx, fit.y - cy) > rr * 0.3 || fit.r < minR || fit.r > maxR) break;
      cx = fit.x; cy = fit.y; rr = fit.r;
    }
    r0 = Math.round(rr);
    out.push({ x: cx, y: cy, r: r0, score: Math.min(1, best) });
  }
  out.sort((a, b) => b.score - a.score);
  // drop duplicates: a centre inside a better circle of about the same size
  const keep: Circle[] = [];
  for (const c of out) if (!keep.some((k) => Math.hypot(k.x - c.x, k.y - c.y) < Math.max(k.r, c.r) * 0.5 && Math.abs(k.r - c.r) < Math.max(k.r, c.r) * 0.4)) keep.push(c);
  return keep.slice(0, o.max ?? 5);
}

/** Algebraic least squares circle through points (Kasa). Null when the points are on a line. */
export function fitCircle(p: number[][]): { x: number; y: number; r: number; rmse: number } | null {
  const n = p.length;
  if (n < 3) return null;
  let mx = 0, my = 0; for (const q of p) { mx += q[0]; my += q[1]; } mx /= n; my /= n;
  let suu = 0, svv = 0, suv = 0, suuu = 0, svvv = 0, suvv = 0, svuu = 0;
  for (const q of p) {
    const u = q[0] - mx, v = q[1] - my;
    suu += u * u; svv += v * v; suv += u * v; suuu += u * u * u; svvv += v * v * v; suvv += u * v * v; svuu += v * u * u;
  }
  const det = suu * svv - suv * suv;
  if (Math.abs(det) < 1e-9 * (suu + svv) ** 2 || det === 0) return null;
  const b1 = 0.5 * (suuu + suvv), b2 = 0.5 * (svvv + svuu);
  const uc = (b1 * svv - b2 * suv) / det, vc = (b2 * suu - b1 * suv) / det;
  const x = uc + mx, y = vc + my;
  const r = Math.sqrt(uc * uc + vc * vc + (suu + svv) / n);
  let se = 0; for (const q of p) se += (Math.hypot(q[0] - x, q[1] - y) - r) ** 2;
  return { x, y, r, rmse: Math.sqrt(se / n) };
}

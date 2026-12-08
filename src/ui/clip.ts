import { useEffect, useRef, useState } from "react";
import { toGray, type Gray } from "../lib/barpath";

/**
 * A video the user picked, ready to be read frame by frame. The picker shows the video element at full resolution; tracking and
 * detection read a copy scaled to at most 480 px wide, so points live in that smaller frame (`dim`).
 */
export function useClip() {
  const vid = useRef<HTMLVideoElement>(null);
  const work = useRef<HTMLCanvasElement | null>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [dim, setDim] = useState({ w: 0, h: 0, dur: 0 });
  const [range, setRange] = useState<[number, number]>([0, 0]);
  /** counts the frames shown, so the picker knows to redraw */
  const [version, setVersion] = useState(0);

  useEffect(() => () => { if (src) URL.revokeObjectURL(src); }, [src]);

  const seek = (t: number) => new Promise<void>((ok) => {
    const v = vid.current!; let done = false;
    const fin = () => { if (done) return; done = true; v.removeEventListener("seeked", fin); ok(); };
    v.addEventListener("seeked", fin); setTimeout(fin, 2500);
    v.currentTime = Math.min(Math.max(0, t), v.duration || t);
  });
  const showFrame = async (t: number) => { await seek(t); setVersion((n) => n + 1); };
  /** the current frame as grayscale at tracking size */
  const grab = (): Gray => {
    const c = (work.current ??= document.createElement("canvas"));
    if (c.width !== dim.w || c.height !== dim.h) { c.width = dim.w; c.height = dim.h; }
    const g = c.getContext("2d", { willReadFrequently: true })!;
    g.drawImage(vid.current!, 0, 0, dim.w, dim.h);
    return toGray(g.getImageData(0, 0, dim.w, dim.h).data, dim.w, dim.h);
  };
  const onFile = (f: File | undefined) => { if (f) setSrc(URL.createObjectURL(f)); };
  const onMeta = () => {
    const v = vid.current!, W = Math.min(480, v.videoWidth || 480), H = Math.round(((v.videoHeight || 270) * W) / (v.videoWidth || 480));
    setDim({ w: W, h: H, dur: v.duration }); setRange([0, Math.min(v.duration, 40)]);
  };
  return { vid, src, dim, range, setRange, version, seek, showFrame, grab, onFile, onMeta };
}

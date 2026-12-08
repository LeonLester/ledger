import { ExternalLink } from "lucide-react";
import { hostOf, openLink } from "../lib/links";
import type { FormLink } from "../types";
import { Sheet } from "./common";

/** Form videos your coach attached to one exercise: the demo in your program, then reviews of your own lifts, newest first. */
export function FormVideos({ exercise, demo, reviews, onClose }: { exercise: string; demo?: string; reviews: FormLink[]; onClose: () => void }) {
  return (
    <Sheet title={`Form: ${exercise}`} onClose={onClose}>
      <div className="stack">
        {demo && (
          <div className="stack" style={{ gap: 4 }}>
            <b>Demo from your coach</b>
            <button className="btn" style={{ justifySelf: "start" }} onClick={() => void openLink(demo)}><ExternalLink size={16} /> Watch on {hostOf(demo)}</button>
          </div>
        )}
        {reviews.length > 0 && <b>Reviews of your form</b>}
        {reviews.map((f) => (
          <div key={f.id} className="stack" style={{ gap: 4 }}>
            <button className="btn" style={{ justifySelf: "start" }} onClick={() => void openLink(f.url)}><ExternalLink size={16} /> {f.title || `Watch on ${hostOf(f.url)}`}</button>
            <div className="faint xs">{new Date(f.created).toLocaleDateString("en-GB")}</div>
            {f.note && <div className="dim small">{f.note}</div>}
          </div>
        ))}
        <button className="btn primary" onClick={onClose}>Done</button>
      </div>
    </Sheet>
  );
}

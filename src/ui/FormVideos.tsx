import { ExternalLink } from "lucide-react";
import { hostOf, openLink } from "../lib/links";
import type { FormLink } from "../types";
import { Sheet } from "./common";

/** Form videos your coach attached to one exercise: the demo in your program, then reviews of your own lifts, newest first. */
export const youtubeSearch = (exercise: string) => `https://www.youtube.com/results?search_query=${encodeURIComponent(`${exercise} form tutorial`)}`;

export function FormVideos({ exercise, demo, own, reviews, onClose }: { exercise: string; demo?: string; /** the video saved on the exercise in the library */ own?: string; reviews: FormLink[]; onClose: () => void }) {
  return (
    <Sheet title={`Form: ${exercise}`} onClose={onClose}>
      <div className="stack">
        {demo && (
          <div className="stack" style={{ gap: 4 }}>
            <b>Demo from your coach</b>
            <button className="btn" style={{ justifySelf: "start" }} onClick={() => void openLink(demo)}><ExternalLink size={16} /> Watch on {hostOf(demo)}</button>
          </div>
        )}
        {own && own !== demo && (
          <div className="stack" style={{ gap: 4 }}>
            <b>How to do it</b>
            <button className="btn" style={{ justifySelf: "start" }} onClick={() => void openLink(own)}><ExternalLink size={16} /> Watch on {hostOf(own)}</button>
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
        {!demo && !own && <p className="dim small">No video saved for this exercise yet. Search YouTube, then paste the link you like in the exercise settings in the Library to keep it here.</p>}
        <button className="btn" style={{ justifySelf: "start" }} onClick={() => void openLink(youtubeSearch(exercise))}><ExternalLink size={16} /> Search YouTube</button>
        <button className="btn primary" onClick={onClose}>Done</button>
      </div>
    </Sheet>
  );
}

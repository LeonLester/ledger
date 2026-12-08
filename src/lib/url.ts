/**
 * Video links a coach attaches to sessions, exercises and form reviews. A link is only ever opened or shown after cleanUrl accepts it,
 * so a stored "javascript:" or "data:" address can never run. The worker applies the same rule when it saves one.
 */
export const MAX_URL = 300;

/** The address as a safe https or http URL, or null when it is blank or not a web link. A bare "youtu.be/x" gets https. */
export function cleanUrl(input: unknown): string | null {
  if (typeof input !== "string") return null;
  let s = input.trim();
  if (!s || s.length > MAX_URL || /\s/.test(s)) return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = `https://${s}`;
  try {
    const u = new URL(s);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    if (!u.hostname.includes(".")) return null;
    return u.toString();
  } catch { return null; }
}

const YT = /^(?:www\.|m\.|music\.)?(?:youtube\.com|youtube-nocookie\.com|youtu\.be)$/i;
/** True for a YouTube address, so the screen can say "YouTube" instead of the bare host. */
export function isYouTube(url: string): boolean {
  try { return YT.test(new URL(url).hostname); } catch { return false; }
}
/** A short name for a link: YouTube, or the host without www. */
export function hostOf(url: string): string {
  try { return isYouTube(url) ? "YouTube" : new URL(url).hostname.replace(/^www\./, ""); } catch { return "link"; }
}

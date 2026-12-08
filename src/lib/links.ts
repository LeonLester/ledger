import { cleanUrl } from "./url";
export { cleanUrl, hostOf, isYouTube, MAX_URL } from "./url";

/** Opens a link in the system browser on the phone, or a new tab on the web. */
export async function openLink(url: string): Promise<void> {
  const u = cleanUrl(url);
  if (!u) return;
  const { isNative } = await import("../native");
  if (isNative) { const { Browser } = await import("@capacitor/browser"); await Browser.open({ url: u }); return; }
  window.open(u, "_blank", "noopener,noreferrer");
}

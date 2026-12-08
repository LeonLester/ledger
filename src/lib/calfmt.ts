import { getLang } from "../i18n";

/** Dates for the calendar screens, in the language of the app. Dates are whole days, so the zone is fixed to keep the day the same everywhere. */
const loc = () => (getLang() === "el" ? "el-GR" : "en-GB");
export const fmt = (d: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(loc(), { timeZone: "UTC", ...o }).format(new Date(`${d}T12:00:00Z`));
/** Thu 10 Dec */
export const dayShort = (d: string) => fmt(d, { weekday: "short", day: "numeric", month: "short" });
/** Thursday 10 December */
export const dayLong = (d: string) => fmt(d, { weekday: "long", day: "numeric", month: "long" });

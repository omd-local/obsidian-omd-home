export interface DisplayTimeOptions {
  locale?: string | string[];
  timeZone?: string;
  now?: number;
}

function validDate(timestamp: number): Date | null {
  if (!Number.isFinite(timestamp) || timestamp <= 0) return null;
  const date = new Date(timestamp);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Presentation only: stored UTC metadata and numeric sorting remain unchanged. */
export function formatDisplayTime(timestamp: number, options: DisplayTimeOptions = {}): string {
  const date = validDate(timestamp);
  if (!date) return "Time unavailable";
  const { locale, timeZone } = options;
  const now = validDate(options.now ?? Date.now());
  const day = new Intl.DateTimeFormat(locale, { year: "numeric", month: "numeric", day: "numeric", timeZone });
  if (now && day.format(date) === day.format(now)) {
    const today = new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(0, "day");
    const time = new Intl.DateTimeFormat(locale, { timeStyle: "short", timeZone }).format(date);
    return `${today} · ${time}`;
  }
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone }).format(date);
}

export function isoDisplayTime(timestamp: number): string | null {
  return validDate(timestamp)?.toISOString() ?? null;
}

/** A readable local time plus UTC for tooltips, accessibility and diagnostics. */
export function formatDisplayTimeDetails(timestamp: number, options: DisplayTimeOptions = {}): string {
  const date = validDate(timestamp);
  if (!date) return "Time unavailable";
  const local = new Intl.DateTimeFormat(options.locale, {
    year: "numeric", month: "short", day: "numeric",
    hour: "numeric", minute: "2-digit", second: "2-digit",
    timeZoneName: "short", timeZone: options.timeZone,
  }).format(date);
  return `${local} · ${date.toISOString()}`;
}

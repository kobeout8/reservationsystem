export const RESTAURANT_TIMEZONE = "Asia/Kuala_Lumpur";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Returns today's date in Malaysia Time (Asia/Kuala_Lumpur, UTC+8) as YYYY-MM-DD.
 */
export function getTodayMyt(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: RESTAURANT_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);

  const year = parts.find((p) => p.type === "year")?.value ?? "1970";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

/**
 * Returns the current wall-clock time in Malaysia Time (Asia/Kuala_Lumpur, UTC+8)
 * as HH:MM:SS (24-hour).
 */
export function getCurrentTimeMyt(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: RESTAURANT_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(now);

  const hour = parts.find((p) => p.type === "hour")?.value ?? "00";
  const minute = parts.find((p) => p.type === "minute")?.value ?? "00";
  const second = parts.find((p) => p.type === "second")?.value ?? "00";
  return `${hour === "24" ? "00" : hour}:${minute}:${second}`;
}

/**
 * Returns a YYYY-MM-DD date string offset by `daysDelta` from today in Malaysia Time.
 */
export function getOffsetDateMyt(daysDelta: number, now: Date = new Date()): string {
  return addDaysIso(getTodayMyt(now), daysDelta);
}

/**
 * Adds `days` calendar days to a YYYY-MM-DD string using UTC calendar arithmetic.
 */
export function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

/**
 * Validates that a string is a real YYYY-MM-DD calendar date.
 */
export function isValidIsoDate(dateStr: string): boolean {
  if (!ISO_DATE_RE.test(dateStr)) return false;
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

/**
 * Returns the full English weekday name (e.g. "Sunday") for a YYYY-MM-DD string.
 */
export function getWeekdayForIsoDate(isoDate: string): string {
  if (!isValidIsoDate(isoDate)) return "";
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });
}

/**
 * Returns the current date and weekday in Malaysia Time (UTC+8),
 * e.g. "2026-12-13 (Sunday)".
 */
export function getCurrentMytDateWithWeekday(now: Date = new Date()): string {
  const today = getTodayMyt(now);
  const weekday = getWeekdayForIsoDate(today);
  return weekday ? `${today} (${weekday})` : today;
}

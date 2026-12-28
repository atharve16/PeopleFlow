export let COMPANY_TIMEZONE = "Asia/Kolkata";

export function setCompanyTimeZone(zone?: string): void {
  if (!zone) return;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone }).format(new Date());
    COMPANY_TIMEZONE = zone;
  } catch {
    // The server date remains authoritative for punch decisions when this device lacks the zone.
  }
}

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
] as const;

const SHORT_MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
] as const;

const WEEKDAYS = [
  "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday",
] as const;

const SHORT_WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

export function companyTodayIso(now: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: COMPANY_TIMEZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(now);
    const year = parts.find((p) => p.type === "year")?.value;
    const month = parts.find((p) => p.type === "month")?.value;
    const day = parts.find((p) => p.type === "day")?.value;
    if (year && month && day) return `${year}-${month}-${day}`;
  } catch {
    // Fall back to local date formatting if Intl timeZone is unavailable
  }
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

export function companyClockSummary(now: Date = new Date()): {
  dateIso: string;
  dateLabel: string;
  timeLabel: string;
  greeting: string;
} {
  const dateIso = companyTodayIso(now);
  let timeLabel = "";
  let hour = now.getHours();
  try {
    timeLabel = new Intl.DateTimeFormat("en-US", {
      timeZone: COMPANY_TIMEZONE,
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }).format(now);
    const hourStr = new Intl.DateTimeFormat("en-US", {
      timeZone: COMPANY_TIMEZONE,
      hour: "numeric",
      hour12: false,
    }).format(now);
    const parsedHour = Number(hourStr);
    if (Number.isFinite(parsedHour)) hour = parsedHour;
  } catch {
    timeLabel = now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  }

  const greeting =
    hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  return {
    dateIso,
    dateLabel: formatCalendarDateWithWeekday(dateIso),
    timeLabel,
    greeting,
  };
}

export function parseIsoDateParts(dateStr: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!year || month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

export function weekdayIndex(dateStr: string): number {
  const parts = parseIsoDateParts(dateStr);
  if (!parts) return -1;
  return new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).getUTCDay();
}

export function formatCalendarDate(dateStr?: string | null): string {
  if (!dateStr) return "—";
  const parts = parseIsoDateParts(dateStr.slice(0, 10));
  if (!parts) return dateStr;
  return `${SHORT_MONTHS[parts.month - 1]} ${parts.day}, ${parts.year}`;
}

export function formatCalendarDateWithWeekday(dateStr?: string | null): string {
  if (!dateStr) return "—";
  const clean = dateStr.slice(0, 10);
  const parts = parseIsoDateParts(clean);
  if (!parts) return dateStr;
  const wd = weekdayIndex(clean);
  const wdName = wd >= 0 ? SHORT_WEEKDAYS[wd] : "";
  return `${wdName}, ${SHORT_MONTHS[parts.month - 1]} ${parts.day}, ${parts.year}`;
}

export function formatWeekdayName(dateStr?: string | null): string {
  if (!dateStr) return "—";
  const wd = weekdayIndex(dateStr.slice(0, 10));
  return wd >= 0 ? WEEKDAYS[wd] : "—";
}

export function formatMonthTitle(year: number, monthIndex0: number): string {
  const safeIdx = ((monthIndex0 % 12) + 12) % 12;
  return `${MONTH_NAMES[safeIdx]} ${year}`;
}

export function formatTimeShort(instantIso?: string | null): string {
  if (!instantIso) return "—";
  const parsed = new Date(instantIso);
  if (Number.isNaN(parsed.getTime())) return "—";
  try {
    return new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
      timeZone: COMPANY_TIMEZONE,
    }).format(parsed);
  } catch {
    return parsed.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  }
}

export function formatDateTimeShort(instantIso?: string | null): string {
  if (!instantIso) return "—";
  const parsed = new Date(instantIso);
  if (Number.isNaN(parsed.getTime())) return "—";
  try {
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
      timeZone: COMPANY_TIMEZONE,
    }).format(parsed);
  } catch {
    return parsed.toLocaleString();
  }
}

export function formatDuration(minutes?: number | null): string {
  if (typeof minutes !== "number" || !Number.isFinite(minutes) || minutes <= 0) {
    return "0m";
  }
  const rounded = Math.round(minutes);
  const hrs = Math.floor(rounded / 60);
  const mins = rounded % 60;
  if (hrs > 0 && mins > 0) return `${hrs}h ${mins}m`;
  if (hrs > 0) return `${hrs}h 0m`;
  return `${mins}m`;
}

export function elapsedMinutesSince(checkInIso?: string | null, nowMs: number = Date.now()): number {
  if (!checkInIso) return 0;
  const start = new Date(checkInIso).getTime();
  if (!Number.isFinite(start) || nowMs <= start) return 0;
  return Math.floor((nowMs - start) / 60_000);
}

export function formatShiftTime(timeStr?: string | null): string {
  if (!timeStr) return "—";
  const match = /^(\d{2}):(\d{2})/.exec(timeStr);
  if (!match) return timeStr;
  const h24 = Number(match[1]);
  const mins = match[2];
  const suffix = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${mins} ${suffix}`;
}

export function monthDateRange(year: number, monthIndex0: number): {
  year: number;
  monthIndex0: number;
  monthKey: string;
  fromDate: string;
  toDate: string;
  daysInMonth: number;
  firstWeekday: number;
} {
  const daysInMonth = new Date(Date.UTC(year, monthIndex0 + 1, 0)).getUTCDate();
  const firstWeekday = new Date(Date.UTC(year, monthIndex0, 1)).getUTCDay();
  const monthNum = String(monthIndex0 + 1).padStart(2, "0");
  const monthKey = `${year}-${monthNum}`;
  return {
    year,
    monthIndex0,
    monthKey,
    fromDate: `${monthKey}-01`,
    toDate: `${monthKey}-${String(daysInMonth).padStart(2, "0")}`,
    daysInMonth,
    firstWeekday,
  };
}

export function shiftMonth(year: number, monthIndex0: number, delta: number): { year: number; monthIndex0: number } {
  const date = new Date(Date.UTC(year, monthIndex0 + delta, 1));
  return { year: date.getUTCFullYear(), monthIndex0: date.getUTCMonth() };
}

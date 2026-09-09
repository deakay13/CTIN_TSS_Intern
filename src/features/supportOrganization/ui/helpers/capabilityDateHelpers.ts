/**
 * Presentation date helpers for Employee Capability matrix UI boundary.
 * Adapts between ISO date strings (persistence) and dd/MM/yyyy strings (DateField UI),
 * strictly preserving exact calendar days without timezone/day-shift regressions.
 */

/**
 * Validates whether a four-digit year, month (1-12), and day (1-31) form a real calendar day.
 * Accounts for Date.UTC's special 0..99-year mapping by using setUTCFullYear.
 */
function isValidCalendarDay(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const utcDate = new Date(Date.UTC(2000, month - 1, day));
  utcDate.setUTCFullYear(year);
  return (
    utcDate.getUTCFullYear() === year &&
    utcDate.getUTCMonth() === month - 1 &&
    utcDate.getUTCDate() === day
  );
}

/**
 * Converts a complete validated ISO date or datetime string
 * (e.g. "2026-08-25T00:00:00.000Z" or "2026-08-25")
 * into display format "dd/MM/yyyy" (e.g. "25/08/2026").
 * If the input is already in "dd/MM/yyyy" format, returns it normalized.
 * Returns "" for any non-date string (e.g. "2026-08-25 Network upgrade"),
 * preserving arbitrary text fields from accidental truncation.
 */
export function isoToDisplayDate(value?: string | null): string {
  if (!value) return "";
  const trimmed = value.trim();
  if (!trimmed) return "";

  // If already in dd/MM/yyyy format:
  const displayMatch = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (displayMatch) {
    const day = Number(displayMatch[1]);
    const month = Number(displayMatch[2]);
    const year = Number(displayMatch[3]);
    if (isValidCalendarDay(year, month, day)) {
      return `${String(day).padStart(2, "0")}/${String(month).padStart(2, "0")}/${String(year).padStart(4, "0")}`;
    }
    return "";
  }

  // Complete date-only YYYY-MM-DD
  const dateOnlyMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const month = Number(dateOnlyMatch[2]);
    const day = Number(dateOnlyMatch[3]);
    if (isValidCalendarDay(year, month, day)) {
      return `${String(day).padStart(2, "0")}/${String(month).padStart(2, "0")}/${String(year).padStart(4, "0")}`;
    }
    return "";
  }

  // Complete ISO datetime (e.g. 2026-08-25T00:00:00.000Z or with offset)
  const dateTimeMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?$/);
  if (dateTimeMatch) {
    const year = Number(dateTimeMatch[1]);
    const month = Number(dateTimeMatch[2]);
    const day = Number(dateTimeMatch[3]);
    const hours = Number(dateTimeMatch[4]);
    const minutes = Number(dateTimeMatch[5]);
    const seconds = Number(dateTimeMatch[6]);

    if (hours > 23 || minutes > 59 || seconds > 59) {
      return "";
    }

    const parsedTime = Date.parse(trimmed);
    if (!Number.isFinite(parsedTime)) {
      return "";
    }

    if (isValidCalendarDay(year, month, day)) {
      return `${String(day).padStart(2, "0")}/${String(month).padStart(2, "0")}/${String(year).padStart(4, "0")}`;
    }
    return "";
  }

  return "";
}

/**
 * Parses a "dd/MM/yyyy" string into a validated four-digit calendar date object
 * or null if invalid format, non-four-digit year, or impossible calendar day (e.g. 31/02/2026, 29/02/1900).
 * Does not impose arbitrary business year ranges (e.g. 1900..2100).
 */
export function parseDisplayDate(value?: string | null): { day: number; month: number; year: number } | null {
  if (!value) return null;
  const trimmed = value.trim();
  const match = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!match) return null;

  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);

  if (!isValidCalendarDay(year, month, day)) {
    return null;
  }

  return { day, month, year };
}

/**
 * Converts a "dd/MM/yyyy" display string into an ISO date-only string "YYYY-MM-DD".
 * Also accepts valid "YYYY-MM-DD" directly for compatibility.
 * Returns null if the string is invalid or nonexistent calendar date.
 */
export function displayDateToIso(value?: string | null): string | null {
  if (!value) return null;
  const trimmed = value.trim();

  const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (isValidCalendarDay(year, month, day)) {
      return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
    return null;
  }

  const parsed = parseDisplayDate(trimmed);
  if (!parsed) return null;
  const { day, month, year } = parsed;
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/**
 * Converts a "dd/MM/yyyy" display string into a UTC ISO string "YYYY-MM-DDT00:00:00.000Z".
 * Returns null if invalid.
 */
export function displayDateToUtcIso(value?: string | null): string | null {
  const iso = displayDateToIso(value);
  if (!iso) return null;
  return `${iso}T00:00:00.000Z`;
}

/**
 * Checks if value is a valid dd/MM/yyyy calendar date string.
 */
export function isValidDisplayDate(value?: string | null): boolean {
  if (!value || !value.trim()) return false;
  return parseDisplayDate(value) !== null;
}

/**
 * Formats an ISO date string into display format for table / card presentation.
 * Returns "—" if empty or invalid.
 */
export function formatDisplayDate(value?: string | null): string {
  const display = isoToDisplayDate(value);
  return display || "—";
}

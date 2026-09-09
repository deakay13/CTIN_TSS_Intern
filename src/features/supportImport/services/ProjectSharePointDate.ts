const DATE_PREFIX = /^(\d{4})-(\d{2})-(\d{2})/;
const OFFSET_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:?\d{2})$/i;
const VIETNAM_DATE_FORMATTER = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Ho_Chi_Minh",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Converts SharePoint DateTime values to the calendar date used by the import file. */
export function normalizeProjectSharePointDate(value: string): string {
  const trimmed = String(value || "").trim();
  const datePrefix = DATE_PREFIX.exec(trimmed);
  if (!datePrefix) return trimmed;
  if (!OFFSET_TIMESTAMP.test(trimmed)) return datePrefix[0];

  const timestamp = new Date(trimmed);
  if (isNaN(timestamp.getTime())) return datePrefix[0];

  const parts = VIETNAM_DATE_FORMATTER.formatToParts(timestamp).reduce<Record<string, string>>((result, part) => {
    result[part.type] = part.value;
    return result;
  }, {});
  return `${parts.year}-${parts.month}-${parts.day}`;
}

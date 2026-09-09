export function normalizeProjectUpdatedDate(value: string): string {
  const trimmed = String(value || "").trim();
  if (!trimmed) return "";

  const vietnameseDate = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(trimmed);
  if (vietnameseDate) {
    return `${vietnameseDate[3]}-${vietnameseDate[2].padStart(2, "0")}-${vietnameseDate[1].padStart(2, "0")}`;
  }

  const isoDate = /^(\d{4}-\d{2}-\d{2})(?:T.*)?$/.exec(trimmed);
  return isoDate ? isoDate[1] : trimmed;
}

export function isValidProjectUpdatedDate(value: string): boolean {
  const trimmed = String(value || "").trim();
  if (!trimmed) return true;
  const acceptedShape = /^\d{1,2}\/\d{1,2}\/\d{4}$/.test(trimmed)
    || /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
    || (/^\d{4}-\d{2}-\d{2}T/.test(trimmed) && !isNaN(Date.parse(trimmed)));
  if (!acceptedShape) return false;

  const normalized = normalizeProjectUpdatedDate(trimmed);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(normalized);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1
    && date.getUTCDate() === day;
}
